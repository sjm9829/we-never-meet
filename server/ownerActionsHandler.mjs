import { randomBytes } from 'node:crypto'
import { accessKeyFromRequest, readJson, sendJson } from './httpUtils.mjs'
import { accessRoleFor, activeParticipantExists, parseState, stateForRole } from './groupState.mjs'

export function createOwnerActionsHandler({
  broadcastGroupUpdate,
  db,
  getGroupRow,
  transferOwner,
}) {
  async function handleOwnerLink(request, response, url, shareId) {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const accessKey = accessKeyFromRequest(request, url)
      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      if (accessRoleFor(row, state, accessKey) !== 'owner') {
        sendJson(response, 403, { error: 'owner access required' })
        return true
      }

      const nextState = {
        ...state,
        ownerKey: `owner-${randomBytes(16).toString('hex')}`,
      }
      const currentOwnerKey = row.owner_key || state.ownerKey
      const result = db
        .prepare(`
          update groups
          set owner_key = ?, state = ?, updated_at = datetime('now')
          where share_id = ?
            and (owner_key = ? or (owner_key is null and ? = ?))
        `)
        .run(
          nextState.ownerKey,
          JSON.stringify(nextState),
          shareId,
          accessKey,
          accessKey,
          currentOwnerKey,
        )
      if (result.changes !== 1) {
        sendJson(response, 409, { error: 'owner link already changed' })
        return true
      }

      broadcastGroupUpdate(nextState)
      sendJson(response, 200, { state: stateForRole(nextState, 'owner') })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  async function handleOwnerTransfer(request, response, url, shareId) {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const targetParticipantId = typeof body.targetParticipantId === 'string' ? body.targetParticipantId : ''
      if (!targetParticipantId) {
        sendJson(response, 400, { error: 'new owner participant required' })
        return true
      }

      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      if (accessRoleFor(row, state, accessKey) !== 'owner') {
        sendJson(response, 403, { error: 'owner access required' })
        return true
      }
      if (targetParticipantId === state.ownerParticipantId || !activeParticipantExists(state, targetParticipantId)) {
        sendJson(response, 403, { error: 'new owner participant invalid' })
        return true
      }

      const nextState = transferOwner(state, targetParticipantId)
      broadcastGroupUpdate(nextState)
      sendJson(response, 200, { state: stateForRole(nextState, 'member') })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  return {
    handleOwnerLink,
    handleOwnerTransfer,
  }
}
