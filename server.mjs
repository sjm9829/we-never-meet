import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serveStaticFile } from './server/staticFiles.mjs'
import { openDatabase } from './server/database.mjs'
import { createGroupRepository } from './server/groupRepository.mjs'
import { createGroupParticipantActions } from './server/groupParticipants.mjs'
import { createOwnerLoginHandler } from './server/ownerLoginHandler.mjs'
import { createMemberNotesHandler } from './server/memberNotesHandler.mjs'
import { createOwnerActionsHandler } from './server/ownerActionsHandler.mjs'
import { createParticipantActionsHandler } from './server/participantActionsHandler.mjs'
import { createSocketUpgradeHandler } from './server/socketUpgradeHandler.mjs'
import { createApiHandler } from './server/apiHandler.mjs'
import { accessKeyFromRequest, headerValue, readJson, sendJson } from './server/httpUtils.mjs'
import { createGroupStreamHub, sendStreamEvent } from './server/groupStreams.mjs'
import { databaseHealth } from './server/health.mjs'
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
const defaultDataDir = resolve(root, 'data')
const dbPath = process.env.WNM_DB_PATH ? resolve(process.env.WNM_DB_PATH) : resolve(defaultDataDir, 'we-never-meet.sqlite')
const dataDir = process.env.WNM_DB_PATH ? dirname(dbPath) : defaultDataDir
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
const handleSocketUpgrade = createSocketUpgradeHandler({
  accessRoleFor,
  activeParticipantExists,
  activeTreasurerParticipantId,
  consumeStreamToken,
  getGroupRow,
  parseState,
  sendStreamEvent,
  stateForRole,
  subscribeGroupSocket,
})

const handleApi = createApiHandler({
  accessKeyFromRequest,
  accessRoleFor,
  activeParticipantExists,
  activeTreasurerParticipantId,
  broadcastGroupUpdate,
  createStreamToken,
  deleteParticipantPrivateData,
  getGroupRow,
  handleMemberNotes,
  handleOwnerLink,
  handleOwnerLogin,
  handleOwnerTransfer,
  handleParticipantEntry,
  handleParticipantLeave,
  handleParticipantPassword,
  headerValue,
  memberUpdateAllowed,
  mergeMemberState,
  mergeOwnerState,
  mergeTreasurerState,
  normalizeState,
  parseState,
  participantNicknamesUnique,
  participantPasswordValidForProfileChange,
  participantProfileChanged,
  readJson,
  reconcileOwnerTreasurerAssignment,
  runTransaction,
  sendJson,
  sendStreamEvent,
  stateForRole,
  subscribeGroupStream,
  syncParticipantAuthNicknames,
  treasurerUpdateAllowed,
  upsertGroup,
  validGroupState,
})

const server = createServer(async (request, response) => {
  if (new URL(request.url ?? '/', 'http://localhost').pathname === '/healthz') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { ok: false, error: 'method_not_allowed' })
      return
    }
    try {
      const health = databaseHealth(db)
      sendJson(response, health.ok ? 200 : 503, health)
    } catch {
      sendJson(response, 503, { ok: false, dataReady: false })
    }
    return
  }

  if (request.url?.startsWith('/api/')) {
    await handleApi(request, response)
    return
  }

  await serveStaticFile(request, response, { distDir })
})
server.on('upgrade', handleSocketUpgrade)

server.listen(port, host, () => {
  console.log(`we-never-meet server listening on http://${host}:${port}`)
  console.log(`we-never-meet sqlite db: ${dbPath}`)
})
