import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { Readable } from 'node:stream'
import { createApiHandler } from './apiHandler.mjs'
import { openDatabase } from './database.mjs'
import { createGroupRepository } from './groupRepository.mjs'
import { createGroupParticipantActions } from './groupParticipants.mjs'
import { createOwnerLoginHandler } from './ownerLoginHandler.mjs'
import { createMemberNotesHandler } from './memberNotesHandler.mjs'
import { createOwnerActionsHandler } from './ownerActionsHandler.mjs'
import { createParticipantActionsHandler } from './participantActionsHandler.mjs'
import { createGroupStreamHub, sendStreamEvent } from './groupStreams.mjs'
import { databaseHealth } from './health.mjs'
import { accessKeyFromRequest, headerValue, readJson, sendJson } from './httpUtils.mjs'
import {
  accessRoleFor,
  activeParticipantExists,
  activeTreasurerParticipantId,
  normalizeState,
  parseState,
  stateForRole,
  validGroupState,
} from './groupState.mjs'
import {
  memberUpdateAllowed,
  mergeMemberState,
  mergeOwnerState,
  mergeTreasurerState,
  reconcileOwnerTreasurerAssignment,
  treasurerUpdateAllowed,
} from './groupMerge.mjs'

// Wire the real modules exactly like server.mjs does (no mocks) against a real SQLite file.
function buildRealStack(dbPath) {
  const db = openDatabase({ dataDir: dirnameOf(dbPath), dbPath })
  const repo = createGroupRepository(db)
  const actions = createGroupParticipantActions({
    deleteParticipantPrivateData: repo.deleteParticipantPrivateData,
    getParticipantAuth: repo.getParticipantAuth,
    runTransaction: repo.runTransaction,
    upsertGroup: repo.upsertGroup,
  })
  const hub = createGroupStreamHub({
    accessRoleFor,
    activeParticipantExists,
    rowFromState: (state) => ({ owner_key: state.ownerKey, member_key: state.memberKey, treasurer_key: state.treasurerKey }),
    stateForRole,
  })
  const ownerActions = createOwnerActionsHandler({
    broadcastGroupUpdate: hub.broadcastGroupUpdate,
    db,
    getGroupRow: repo.getGroupRow,
    transferOwner: actions.transferOwner,
  })
  const participantActions = createParticipantActionsHandler({
    broadcastGroupUpdate: hub.broadcastGroupUpdate,
    getGroupRow: repo.getGroupRow,
    getParticipantAuth: repo.getParticipantAuth,
    insertParticipantAuth: repo.insertParticipantAuth,
    leaveParticipant: actions.leaveParticipant,
    palette: ['#a9c7e8'],
    resetParticipantPassword: repo.resetParticipantPassword,
    runTransaction: repo.runTransaction,
    upsertGroup: repo.upsertGroup,
  })
  const ownerLogin = createOwnerLoginHandler({
    getGroupRow: repo.getGroupRow,
    getParticipantAuth: repo.getParticipantAuth,
  })
  const memberNotes = createMemberNotesHandler({
    getGroupRow: repo.getGroupRow,
    getMemberNotes: repo.getMemberNotes,
    upsertMemberNote: repo.upsertMemberNote,
  })
  const handleApi = createApiHandler({
    accessKeyFromRequest,
    accessRoleFor,
    activeParticipantExists,
    activeTreasurerParticipantId,
    broadcastGroupUpdate: hub.broadcastGroupUpdate,
    createStreamToken: hub.createStreamToken,
    deleteParticipantPrivateData: repo.deleteParticipantPrivateData,
    getGroupRow: repo.getGroupRow,
    handleMemberNotes: memberNotes.handleMemberNotes,
    handleOwnerLink: ownerActions.handleOwnerLink,
    handleOwnerLogin: ownerLogin.handleOwnerLogin,
    handleOwnerTransfer: ownerActions.handleOwnerTransfer,
    handleParticipantEntry: participantActions.handleParticipantEntry,
    handleParticipantLeave: participantActions.handleParticipantLeave,
    handleParticipantPassword: participantActions.handleParticipantPassword,
    headerValue,
    memberUpdateAllowed,
    mergeMemberState,
    mergeOwnerState,
    mergeTreasurerState,
    normalizeState,
    parseState,
    participantNicknamesUnique: actions.participantNicknamesUnique,
    participantPasswordValidForProfileChange: actions.participantPasswordValidForProfileChange,
    participantProfileChanged: actions.participantProfileChanged,
    readJson,
    reconcileOwnerTreasurerAssignment,
    runTransaction: repo.runTransaction,
    sendJson,
    sendStreamEvent,
    stateForRole,
    subscribeGroupStream: hub.subscribeGroupStream,
    syncParticipantAuthNicknames: repo.syncParticipantAuthNicknames,
    treasurerUpdateAllowed,
    upsertGroup: repo.upsertGroup,
    validGroupState,
  })
  return { db, handleApi, health: () => databaseHealth(db) }
}

function dirnameOf(p) {
  const idx = p.lastIndexOf('/')
  return idx > 0 ? p.slice(0, idx) : '.'
}

function jsonRequest(method, url, body, headers = {}) {
  const raw = body === undefined ? '' : JSON.stringify(body)
  const stream = Readable.from(raw ? [raw] : [])
  stream.method = method
  stream.url = url
  stream.headers = headers
  stream.socket = { remoteAddress: '127.0.0.1' }
  return stream
}

function captureResponse() {
  return {
    status: 0,
    headers: null,
    body: null,
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(payload) { this.body = payload },
  }
}

describe('server cross-layer integration (real modules + real SQLite)', () => {
  let tempRoot
  let stack

  beforeAll(() => {
    tempRoot = mkdtempSync('wnm-it-')
    stack = buildRealStack(`${tempRoot}/state.sqlite`)
  })

  afterAll(() => {
    rmSync(tempRoot, { recursive: true, force: true })
  })

  it('health reports dataReady from real db', async () => {
    const health = await stack.health()
    expect(health.ok).toBe(true)
    expect(health.dataReady).toBe(true)
  })

  it('PUT creates a group then GET returns the persisted state (write->read across layers)', async () => {
    const shareId = 'itgroup'
    const createState = {
      shareId,
      name: 'It Group',
      month: '2026-09',
      ownerKey: 'own-1',
      memberKey: 'mem-1',
      treasurerKey: 'tre-1',
      ownerParticipantId: 'p1',
      treasurerParticipantId: undefined,
      participants: [{ id: 'p1', nickname: 'Owner', color: '#a9c7e8' }],
      availability: [],
      meetups: [],
      dues: [],
      expenses: [],
      incomes: [],
      specialDays: [],
      dueTargets: [],
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
      blockedNicknameKeys: [],
    }

    const putReq = jsonRequest('PUT', `http://localhost/api/groups/${shareId}`, { accessKey: 'own-1', state: createState })
    const putRes = captureResponse()
    const putHandled = await stack.handleApi(putReq, putRes)
    expect(putHandled).toBe(true)
    expect(putRes.status).toBe(200)
    const putBody = JSON.parse(putRes.body)
    expect(putBody.state.name).toBe('It Group')
    expect(putBody.state.participants).toHaveLength(1)

    const getReq = { method: 'GET', url: `http://localhost/api/groups/${shareId}?accessKey=mem-1`, headers: {} }
    const getRes = captureResponse()
    const getHandled = await stack.handleApi(getReq, getRes)
    expect(getHandled).toBe(true)
    expect(getRes.status).toBe(200)
    expect(JSON.parse(getRes.body).state.name).toBe('It Group')
  })

  it('unknown group returns 404 from real repository', async () => {
    const req = { method: 'GET', url: 'http://localhost/api/groups/does-not-exist?accessKey=mem-1', headers: {} }
    const res = captureResponse()
    const handled = await stack.handleApi(req, res)
    expect(handled).toBe(true)
    expect(res.status).toBe(404)
  })

  it('wrong access key returns 403', async () => {
    const req = { method: 'GET', url: 'http://localhost/api/groups/itgroup?accessKey=nope', headers: {} }
    const res = captureResponse()
    await stack.handleApi(req, res)
    expect(res.status).toBe(403)
  })

  it('participant entry creates a participant and persists auth', async () => {
    const body = { accessKey: 'mem-1', nickname: 'Alice', password: 'pw123' }
    const req = jsonRequest('POST', 'http://localhost/api/groups/itgroup/participants', body)
    const res = captureResponse()
    const handled = await stack.handleApi(req, res)
    expect(handled).toBe(true)
    expect(res.status).toBe(200)
    const out = JSON.parse(res.body)
    expect(out.participantId).toBeTruthy()
    expect(out.state.participants.some((p) => p.nickname === 'Alice')).toBe(true)
  })
})
