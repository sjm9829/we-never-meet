import { describe, expect, it, vi } from 'vitest'
import { createApiHandler } from './apiHandler.mjs'

function makeDeps(overrides = {}) {
  const baseDeps = {
    accessKeyFromRequest: vi.fn((request) => 'member-key'),
    accessRoleFor: vi.fn(() => 'member'),
    activeParticipantExists: vi.fn(() => true),
    activeTreasurerParticipantId: vi.fn(() => undefined),
    broadcastGroupUpdate: vi.fn(),
    createStreamToken: vi.fn(() => 'test-token'),
    deleteParticipantPrivateData: vi.fn(),
    getGroupRow: vi.fn(() => ({
      owner_key: 'owner-key',
      member_key: 'member-key',
      treasurer_key: 'treasurer-key',
      state: JSON.stringify({
        shareId: 'test-share',
        ownerKey: 'owner-key',
        memberKey: 'member-key',
        treasurerKey: 'treasurer-key',
        participants: [],
        availability: [],
        meetups: [],
        dues: [],
        expenses: [],
        incomes: [],
        specialDays: [],
        dueTargets: [],
        settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
        blockedNicknameKeys: [],
      }),
    })),
    handleMemberNotes: vi.fn(() => true),
    handleOwnerLink: vi.fn(() => true),
    handleOwnerLogin: vi.fn(() => true),
    handleOwnerTransfer: vi.fn(() => true),
    handleParticipantEntry: vi.fn(() => true),
    handleParticipantLeave: vi.fn(() => true),
    handleParticipantPassword: vi.fn(() => true),
    headerValue: vi.fn(() => ''),
    memberUpdateAllowed: vi.fn(() => true),
    mergeMemberState: vi.fn((existing, next) => next),
    mergeOwnerState: vi.fn((existing, next) => next),
    mergeTreasurerState: vi.fn((existing, next) => next),
    normalizeState: vi.fn((row, state) => state),
    parseState: vi.fn((row) => JSON.parse(row.state)),
    participantNicknamesUnique: vi.fn(() => true),
    participantPasswordValidForProfileChange: vi.fn(() => true),
    participantProfileChanged: vi.fn(() => false),
    readJson: vi.fn(async () => ({ accessKey: 'member-key', state: {} })),
    reconcileOwnerTreasurerAssignment: vi.fn((existing, next) => next),
    runTransaction: vi.fn((fn) => fn()),
    sendJson: vi.fn((response, status, body) => {
      response.status = status
      response.body = body
    }),
    sendStreamEvent: vi.fn((stream, type, data) => {
      stream.events = stream.events || []
      stream.events.push({ type, data })
    }),
    stateForRole: vi.fn((state, role) => ({ ...state, role })),
    subscribeGroupStream: vi.fn((shareId, response) => ({ shareId, response })),
    syncParticipantAuthNicknames: vi.fn(),
    treasurerUpdateAllowed: vi.fn(() => true),
    upsertGroup: vi.fn(),
    validGroupState: vi.fn(() => true),
  }
  return { ...baseDeps, ...overrides }
}

describe('createApiHandler', () => {
  it('returns 404 for unknown /api path', async () => {
    const deps = makeDeps()
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/unknown' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 404, { error: 'not found' })
  })

  it('delegates /api/owner-login to handleOwnerLogin', async () => {
    const deps = makeDeps()
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/owner-login' }
    const response = {}

    const handled = await handler(request, response)

    expect(deps.handleOwnerLogin).toHaveBeenCalledWith(request, response)
    expect(handled).toBe(true)
  })

  it('delegates /api/owner-recovery to handleOwnerLogin', async () => {
    const deps = makeDeps()
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/owner-recovery' }
    const response = {}

    const handled = await handler(request, response)

    expect(deps.handleOwnerLogin).toHaveBeenCalledWith(request, response)
    expect(handled).toBe(true)
  })

  it('rejects non-POST for /api/groups/:shareId/stream-token with 405', async () => {
    const deps = makeDeps()
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share/stream-token', method: 'GET' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 405, { error: 'method not allowed' })
  })

  it('GET /api/groups/:shareId with valid access returns stateForRole output', async () => {
    const mockState = { visible: true, role: 'member' }
    const deps = makeDeps({
      stateForRole: vi.fn((state, role) => mockState),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share', method: 'GET' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.stateForRole).toHaveBeenCalledWith(
      JSON.parse(deps.getGroupRow().state),
      'member',
    )
    expect(deps.sendJson).toHaveBeenCalledWith(response, 200, { state: mockState })
  })

  it('GET missing group returns 404', async () => {
    const deps = makeDeps({
      getGroupRow: vi.fn(() => null),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/missing-share', method: 'GET' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 404, { error: 'group not found' })
  })

  it('GET invalid access returns 403', async () => {
    const deps = makeDeps({
      accessRoleFor: vi.fn(() => null),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share', method: 'GET' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 403, { error: 'invalid access key' })
  })

  it('POST stream-token success returns token', async () => {
    const deps = makeDeps({
      headerValue: vi.fn((request, header) => {
        if (header === 'x-wnm-participant-id') return 'p1'
        if (header === 'x-wnm-access-key') return 'member-key'
        return ''
      }),
      createStreamToken: vi.fn(() => 'stream-token-1'),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share/stream-token', method: 'POST' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 200, { token: 'stream-token-1' })
  })

  it('POST stream-token treasurer mismatch returns 403', async () => {
    const deps = makeDeps({
      accessRoleFor: vi.fn(() => 'treasurer'),
      activeTreasurerParticipantId: vi.fn(() => 'p2'),
      headerValue: vi.fn((request, header) => {
        if (header === 'x-wnm-participant-id') return 'p1'
        if (header === 'x-wnm-access-key') return 'treasurer-key'
        return ''
      }),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share/stream-token', method: 'POST' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 403, { error: 'treasurer participant required' })
  })

  it('POST stream-token invalid participant returns 403', async () => {
    const deps = makeDeps({
      headerValue: vi.fn((request, header) => {
        if (header === 'x-wnm-participant-id') return 'missing'
        if (header === 'x-wnm-access-key') return 'member-key'
        return ''
      }),
      activeParticipantExists: vi.fn(() => false),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share/stream-token', method: 'POST' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 403, { error: 'invalid participant' })
  })

  it('GET events SSE success writes headers and sends stream event', async () => {
    const mockStream = { events: [] }
    const deps = makeDeps({
      accessKeyFromRequest: vi.fn(() => 'member-key'),
      headerValue: vi.fn((request, header) => {
        if (header === 'x-wnm-participant-id') return 'p1'
        return ''
      }),
      subscribeGroupStream: vi.fn(() => mockStream),
      stateForRole: vi.fn(() => ({ visible: true })),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share/events', method: 'GET' }
    const response = { writeHead: vi.fn() }

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(response.writeHead).toHaveBeenCalledWith(200, expect.objectContaining({
      'Content-Type': 'text/event-stream; charset=utf-8',
    }))
    expect(deps.subscribeGroupStream).toHaveBeenCalledWith('test-share', response, 'p1', 'member-key')
    expect(deps.sendStreamEvent).toHaveBeenCalledWith(mockStream, 'group', { state: { visible: true } })
  })

  it('PUT member update with existing row merges and broadcasts', async () => {
    const nextInputState = { participants: [{ id: 'p1', nickname: 'test' }] }
    const normalizedState = { ...nextInputState, normalized: true }
    const nextMergedState = { ...normalizedState, merged: true }
    const deps = makeDeps({
      readJson: vi.fn(async () => ({
        accessKey: 'member-key',
        actorParticipantId: 'p1',
        actorPassword: 'pw',
        state: nextInputState,
      })),
      normalizeState: vi.fn(() => normalizedState),
      validGroupState: vi.fn(() => true),
      participantNicknamesUnique: vi.fn(() => true),
      memberUpdateAllowed: vi.fn(() => true),
      participantProfileChanged: vi.fn(() => false),
      mergeMemberState: vi.fn(() => nextMergedState),
      stateForRole: vi.fn(() => ({ saved: true })),
    })
    const handler = createApiHandler(deps)

    const request = { url: 'http://localhost/api/groups/test-share', method: 'PUT' }
    const response = {}

    const handled = await handler(request, response)

    expect(handled).toBe(true)
    expect(deps.runTransaction).toHaveBeenCalled()
    expect(deps.upsertGroup).toHaveBeenCalledWith(nextMergedState)
    expect(deps.broadcastGroupUpdate).toHaveBeenCalledWith(nextMergedState)
    expect(deps.sendJson).toHaveBeenCalledWith(response, 200, { state: { saved: true } })
  })
})
