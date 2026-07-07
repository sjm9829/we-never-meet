import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serveStaticFile } from './server/staticFiles.mjs'
import { openDatabase } from './server/database.mjs'
import { createGroupRepository } from './server/groupRepository.mjs'
import { createGroupParticipantActions } from './server/groupParticipants.mjs'
import { createOwnerLoginHandler } from './server/ownerLoginHandler.mjs'
import { createMemberNotesHandler } from './server/memberNotesHandler.mjs'
import { createOwnerActionsHandler } from './server/ownerActionsHandler.mjs'
import { createParticipantActionsHandler } from './server/participantActionsHandler.mjs'
import { accessKeyFromRequest, headerValue, readJson, sendJson } from './server/httpUtils.mjs'
import { createGroupStreamHub, sendStreamEvent } from './server/groupStreams.mjs'
import {
  memberUpdateAllowed,
  mergeMemberState,
  mergeOwnerState,
  mergeTreasurerState,
  reconcileOwnerTreasurerAssignment,
  treasurerUpdateAllowed,
} from './server/groupMerge.mjs'
import {
  accessRoleFor,
  activeParticipantExists,
  activeTreasurerParticipantId,
  normalizeState,
  parseState,
  stateForRole,
  validGroupState,
} from './server/groupState.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const distDir = resolve(root, 'dist')
const dataDir = resolve(root, 'data')
const dbPath = process.env.WNM_DB_PATH ? resolve(process.env.WNM_DB_PATH) : resolve(dataDir, 'we-never-meet.sqlite')
const host = process.env.HOST ?? '0.0.0.0'
const port = Number(process.env.PORT ?? 5173)
const palette = ['#a9c7e8', '#e94b4b', '#e8b6d9', '#8fd39a', '#f3df8e', '#d8b4fe', '#80cbc4']

const db = openDatabase({ dataDir, dbPath })
const {
  deleteParticipantPrivateData,
  getGroupRow,
  getMemberNotes,
  getParticipantAuth,
  insertParticipantAuth,
  resetParticipantPassword,
  runTransaction,
  syncParticipantAuthNicknames,
  upsertGroup,
  upsertMemberNote,
} = createGroupRepository(db)
const {
  leaveParticipant,
  participantNicknamesUnique,
  participantPasswordValidForProfileChange,
  participantProfileChanged,
  transferOwner,
} = createGroupParticipantActions({
  deleteParticipantPrivateData,
  getParticipantAuth,
  runTransaction,
  upsertGroup,
})
const handleOwnerLogin = createOwnerLoginHandler({
  getGroupRow,
  getParticipantAuth,
})
const handleMemberNotes = createMemberNotesHandler({
  getGroupRow,
  getMemberNotes,
  upsertMemberNote,
})

function rowFromState(state) {
  return {
    owner_key: state.ownerKey,
    member_key: state.memberKey,
    treasurer_key: state.treasurerKey,
  }
}

const {
  broadcastGroupUpdate,
  consumeStreamToken,
  createStreamToken,
  subscribeGroupSocket,
  subscribeGroupStream,
} = createGroupStreamHub({
  accessRoleFor,
  activeParticipantExists,
  rowFromState,
  stateForRole,
})
const {
  handleOwnerLink,
  handleOwnerTransfer,
} = createOwnerActionsHandler({
  broadcastGroupUpdate,
  db,
  getGroupRow,
  transferOwner,
})
const {
  handleParticipantEntry,
  handleParticipantLeave,
  handleParticipantPassword,
} = createParticipantActionsHandler({
  broadcastGroupUpdate,
  getGroupRow,
  getParticipantAuth,
  insertParticipantAuth,
  leaveParticipant,
  palette,
  resetParticipantPassword,
  runTransaction,
  upsertGroup,
})

async function handleApi(request, response) {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/api/owner-login' || url.pathname === '/api/owner-recovery') {
    return handleOwnerLogin(request, response)
  }

  const [, resource, shareId, childResource] = url.pathname.match(/^\/api\/(groups)\/([^/]+)(?:\/(events|participants|participant-leave|participant-password|notes|owner-link|owner-transfer|stream-token))?$/) ?? []
  if (resource !== 'groups' || !shareId) {
    sendJson(response, 404, { error: 'not found' })
    return true
  }

  if (childResource === 'stream-token') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    const accessKey = headerValue(request, 'x-wnm-access-key') ?? ''
    const participantId = headerValue(request, 'x-wnm-participant-id') ?? ''
    const row = getGroupRow(shareId)
    if (!row) {
      sendJson(response, 404, { error: 'group not found' })
      return true
    }
    const state = parseState(row)
    if (!accessRoleFor(row, state, accessKey)) {
      sendJson(response, 403, { error: 'invalid access key' })
      return true
    }
    const role = accessRoleFor(row, state, accessKey)
    const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)
    if (role === 'treasurer' && assignedTreasurerParticipantId && participantId !== assignedTreasurerParticipantId) {
      sendJson(response, 403, { error: 'treasurer participant required' })
      return true
    }
    if (participantId && !activeParticipantExists(state, participantId)) {
      sendJson(response, 403, { error: 'invalid participant' })
      return true
    }

    sendJson(response, 200, { token: createStreamToken(shareId, participantId, accessKey) })
    return true
  }

  if (childResource === 'events') {
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    const accessKey = accessKeyFromRequest(request, url)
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
    const participantId = headerValue(request, 'x-wnm-participant-id') ?? ''
    const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)
    if (role === 'treasurer' && assignedTreasurerParticipantId && participantId !== assignedTreasurerParticipantId) {
      sendJson(response, 403, { error: 'treasurer participant required' })
      return true
    }

    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-api',
    })
    const stream = subscribeGroupStream(shareId, response, participantId, accessKey)
    sendStreamEvent(stream, 'group', { state: stateForRole(state, role) })
    return true
  }

  if (childResource === 'owner-link') {
    return handleOwnerLink(request, response, url, shareId)
  }

  if (childResource === 'owner-transfer') {
    return handleOwnerTransfer(request, response, url, shareId)
  }

  if (childResource === 'participants') {
    return handleParticipantEntry(request, response, url, shareId)
  }

  if (childResource === 'participant-password') {
    return handleParticipantPassword(request, response, url, shareId)
  }

  if (childResource === 'participant-leave') {
    return handleParticipantLeave(request, response, url, shareId)
  }

  if (childResource === 'notes') {
    return handleMemberNotes(request, response, url, shareId)
  }

  if (request.method === 'GET') {
    const accessKey = accessKeyFromRequest(request, url)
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
    sendJson(response, 200, { state: stateForRole(state, role) })
    return true
  }

  if (request.method === 'PUT') {
    try {
      const body = await readJson(request)
      const accessKey = typeof body.accessKey === 'string' ? body.accessKey : ''
      const actorParticipantId = typeof body.actorParticipantId === 'string' ? body.actorParticipantId : undefined
      const actorPassword = typeof body.actorPassword === 'string' ? body.actorPassword : ''
      const inputState = body.state

      const result = runTransaction(() => {
        const row = getGroupRow(shareId)
        let state = inputState
        const existingState = row ? parseState(row) : null
        const role = row
          ? accessRoleFor(row, existingState, accessKey)
          : accessKey === state?.ownerKey
            ? 'owner'
            : accessKey === state?.treasurerKey
              ? 'treasurer'
              : accessKey === state?.memberKey
                ? 'member'
                : null
        if (!role) {
          return { status: 403, body: { error: 'invalid access key' } }
        }
        state = normalizeState(
          row ?? { owner_key: state?.ownerKey, member_key: state?.memberKey, treasurer_key: state?.treasurerKey },
          state,
          row ? role : 'owner',
        )
        if (!validGroupState(state, shareId)) {
          return { status: 400, body: { error: 'invalid group state' } }
        }
        if (!participantNicknamesUnique(state)) {
          return { status: 400, body: { error: 'nickname already in use' } }
        }

        if (!row) {
          upsertGroup(state)
          return { status: 200, body: { state: stateForRole(state, role) }, broadcast: state }
        }

        const effectiveRole =
          role === 'member' && actorParticipantId === activeTreasurerParticipantId(existingState) ? 'treasurer' : role
        if (role === 'member' && actorParticipantId && !activeParticipantExists(existingState, actorParticipantId)) {
          return { status: 403, body: { error: 'removed participant cannot update group' } }
        }
        if (effectiveRole === 'treasurer') {
          const assignedTreasurerParticipantId = activeTreasurerParticipantId(existingState)
          if (!assignedTreasurerParticipantId || actorParticipantId !== assignedTreasurerParticipantId) {
            return { status: 403, body: { error: 'treasurer participant required' } }
          }
        }
        if (effectiveRole === 'member' && !memberUpdateAllowed(existingState, state)) {
          return { status: 403, body: { error: 'member access cannot update organizer fields' } }
        }
        if (effectiveRole === 'treasurer' && !treasurerUpdateAllowed(existingState, state)) {
          return { status: 403, body: { error: 'treasurer access cannot update owner fields' } }
        }
        const allowActorProfileUpdate = participantProfileChanged(existingState, state, actorParticipantId)
        if (
          allowActorProfileUpdate &&
          !participantPasswordValidForProfileChange(shareId, existingState, actorParticipantId, actorPassword)
        ) {
          return { status: 403, body: { error: 'invalid nickname password' } }
        }

        let nextState =
          effectiveRole === 'owner'
            ? mergeOwnerState(existingState, state, actorParticipantId)
            : effectiveRole === 'treasurer'
              ? mergeTreasurerState(existingState, state, actorParticipantId, allowActorProfileUpdate)
              : mergeMemberState(existingState, state, actorParticipantId, allowActorProfileUpdate)
        if (effectiveRole === 'owner') nextState = reconcileOwnerTreasurerAssignment(existingState, nextState)
        if (!participantNicknamesUnique(nextState)) {
          return { status: 400, body: { error: 'nickname already in use' } }
        }
        const removedParticipantIds = existingState.participants
          .filter((participant) => !nextState.participants.some((nextParticipant) => nextParticipant.id === participant.id))
          .map((participant) => participant.id)
        if (effectiveRole === 'owner') deleteParticipantPrivateData(shareId, removedParticipantIds)
        syncParticipantAuthNicknames(shareId, existingState, nextState)
        upsertGroup(nextState)
        return { status: 200, body: { state: stateForRole(nextState, role) }, broadcast: nextState }
      })

      if (result.broadcast) broadcastGroupUpdate(result.broadcast)
      sendJson(response, result.status, result.body)
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  sendJson(response, 405, { error: 'method not allowed' })
  return true
}

const server = createServer(async (request, response) => {
  if (request.url?.startsWith('/api/')) {
    await handleApi(request, response)
    return
  }

  await serveStaticFile(request, response, { distDir })
})

function rejectUpgrade(socket, statusCode, message) {
  socket.write(`HTTP/1.1 ${statusCode} ${message}\r\nConnection: close\r\n\r\n`)
  socket.destroy()
}

function selectedWebSocketProtocol(request) {
  const value = request.headers['sec-websocket-protocol']
  if (typeof value !== 'string') return ''
  return value.split(',').map((protocol) => protocol.trim()).find(Boolean) ?? ''
}

server.on('upgrade', (request, socket) => {
  try {
    const url = new URL(request.url ?? '', 'http://localhost')
    const [, shareId] = url.pathname.match(/^\/api\/groups\/([^/]+)\/socket$/) ?? []
    if (!shareId) {
      rejectUpgrade(socket, 404, 'Not Found')
      return
    }

    const token = selectedWebSocketProtocol(request)
    const record = consumeStreamToken(token, shareId)
    if (!record) {
      rejectUpgrade(socket, 401, 'Unauthorized')
      return
    }

    const row = getGroupRow(shareId)
    if (!row) {
      rejectUpgrade(socket, 404, 'Not Found')
      return
    }
    const state = parseState(row)
    const role = accessRoleFor(row, state, record.accessKey)
    if (!role) {
      rejectUpgrade(socket, 403, 'Forbidden')
      return
    }
    const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)
    if (role === 'treasurer' && assignedTreasurerParticipantId && record.participantId !== assignedTreasurerParticipantId) {
      rejectUpgrade(socket, 403, 'Forbidden')
      return
    }
    if (record.participantId && !activeParticipantExists(state, record.participantId)) {
      rejectUpgrade(socket, 403, 'Forbidden')
      return
    }

    const key = request.headers['sec-websocket-key']
    if (typeof key !== 'string') {
      rejectUpgrade(socket, 400, 'Bad Request')
      return
    }

    const accept = createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64')

    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      `Sec-WebSocket-Protocol: ${token}`,
      '\r\n',
    ].join('\r\n'))

    const stream = subscribeGroupSocket(shareId, socket, record.participantId, record.accessKey)
    if (!stream) return
    sendStreamEvent(stream, 'group', { state: stateForRole(state, role) })
  } catch {
    rejectUpgrade(socket, 400, 'Bad Request')
  }
})

server.listen(port, host, () => {
  console.log(`we-never-meet server listening on http://${host}:${port}`)
  console.log(`we-never-meet sqlite db: ${dbPath}`)
})
