import { randomUUID } from 'node:crypto'
import { normalizeNickname, validPassword, verifyPassword } from './authUtils.mjs'
import { accessKeyFromRequest, readJson, sendJson } from './httpUtils.mjs'
import {
  accessRoleFor,
  activeParticipantExists,
  activeParticipants,
  activeTreasurerParticipantId,
  parseState,
  participantIsActive,
  stateForRole,
} from './groupState.mjs'

export function createParticipantActionsHandler({
  broadcastGroupUpdate,
  getGroupRow,
  getParticipantAuth,
  insertParticipantAuth,
  leaveParticipant,
  palette,
  resetParticipantPassword,
  runTransaction,
  upsertGroup,
}) {
  async function handleParticipantEntry(request, response, url, shareId) {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!nickname || !validPassword(password)) {
        sendJson(response, 400, { error: 'nickname and password required' })
        return true
      }

      const result = runTransaction(() => {
        const row = getGroupRow(shareId)
        if (!row) {
          return { status: 404, body: { error: 'group not found' } }
        }
        const state = parseState(row)
        const role = accessRoleFor(row, state, accessKey)
        if (!role) {
          return { status: 403, body: { error: 'invalid access key' } }
        }
        const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)

        const nicknameKey = normalizeNickname(nickname)
        if (state.blockedNicknameKeys.includes(nicknameKey)) {
          return { status: 403, body: { error: 'participant removed' } }
        }
        const authRow = getParticipantAuth(shareId, nicknameKey)
        if (authRow && !verifyPassword(password, authRow)) {
          return { status: 403, body: { error: 'invalid nickname password' } }
        }

        const existingParticipant = state.participants.find(
          (participant) => participantIsActive(participant) && normalizeNickname(participant.nickname) === nicknameKey,
        )

        if (existingParticipant) {
          if (role === 'treasurer' && assignedTreasurerParticipantId && existingParticipant.id !== assignedTreasurerParticipantId) {
            return { status: 403, body: { error: 'treasurer already assigned' } }
          }
          if (role === 'treasurer' && !assignedTreasurerParticipantId) {
            return { status: 403, body: { error: 'treasurer participant required' } }
          }
          if (!authRow) insertParticipantAuth(shareId, nicknameKey, existingParticipant.id, password)
          return { status: 200, body: { state: stateForRole(state, role), participantId: existingParticipant.id } }
        }

        if (role === 'treasurer') {
          return { status: 403, body: { error: assignedTreasurerParticipantId ? 'treasurer already assigned' : 'treasurer participant required' } }
        }

        const participant = {
          id: randomUUID(),
          nickname,
          color: palette[activeParticipants(state.participants).length % palette.length],
        }
        const nextState = {
          ...state,
          participants: [...state.participants, participant],
        }
        insertParticipantAuth(shareId, nicknameKey, participant.id, password)
        upsertGroup(nextState)
        return {
          status: 200,
          body: { state: stateForRole(nextState, role), participantId: participant.id },
          broadcast: nextState,
        }
      })

      if (result.broadcast) broadcastGroupUpdate(result.broadcast)
      sendJson(response, result.status, result.body)
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  async function handleParticipantPassword(request, response, url, shareId) {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const participantId = typeof body.participantId === 'string' ? body.participantId : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!participantId || !validPassword(password)) {
        sendJson(response, 400, { error: 'participant and password required' })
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

      const participant = state.participants.find((candidate) => candidate.id === participantId)
      if (!participantIsActive(participant)) {
        sendJson(response, 403, { error: 'invalid participant' })
        return true
      }

      resetParticipantPassword(shareId, normalizeNickname(participant.nickname), participant.id, password)
      sendJson(response, 200, { ok: true })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  async function handleParticipantLeave(request, response, url, shareId) {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const participantId = typeof body.participantId === 'string' ? body.participantId : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!participantId || !validPassword(password)) {
        sendJson(response, 400, { error: 'participant and password required' })
        return true
      }

      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      const role = accessRoleFor(row, state, accessKey)
      if (!role) {
        sendJson(response, 403, { error: 'invalid access key' })
        return true
      }
      if (participantId === state.ownerParticipantId) {
        sendJson(response, 403, { error: 'owner cannot leave group' })
        return true
      }
      if (!activeParticipantExists(state, participantId)) {
        sendJson(response, 403, { error: 'invalid participant' })
        return true
      }
      const participant = state.participants.find((candidate) => candidate.id === participantId)
      const authRow = participant ? getParticipantAuth(shareId, normalizeNickname(participant.nickname)) : null
      if (!authRow || authRow.participant_id !== participantId || !verifyPassword(password, authRow)) {
        sendJson(response, 403, { error: 'invalid nickname password' })
        return true
      }

      const wasTreasurerParticipant = participantId === activeTreasurerParticipantId(state)
      const nextState = leaveParticipant(shareId, state, participantId)
      broadcastGroupUpdate(nextState)
      sendJson(response, 200, { state: stateForRole(nextState, wasTreasurerParticipant ? 'member' : role) })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  return {
    handleParticipantEntry,
    handleParticipantLeave,
    handleParticipantPassword,
  }
}
