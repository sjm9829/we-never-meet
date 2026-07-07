import { describe, expect, it, vi } from 'vitest'
import { createSocketUpgradeHandler } from './socketUpgradeHandler.mjs'

function makeDeps(overrides = {}) {
  const baseDeps = {
    consumeStreamToken: vi.fn((token, shareId) => ({ accessKey: 'member-key', participantId: 'p1' })),
    getGroupRow: vi.fn(() => ({
      owner_key: 'owner-key',
      member_key: 'member-key',
      treasurer_key: 'treasurer-key',
      state: JSON.stringify({
        shareId: 'test-share',
        ownerKey: 'owner-key',
        memberKey: 'member-key',
        treasurerKey: 'treasurer-key',
        participants: [{ id: 'p1', nickname: 'Member', color: '#a9c7e8' }],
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
    parseState: vi.fn((row) => JSON.parse(row.state)),
    accessRoleFor: vi.fn(() => 'member'),
    activeTreasurerParticipantId: vi.fn(() => undefined),
    activeParticipantExists: vi.fn(() => true),
    subscribeGroupSocket: vi.fn((shareId, socket) => ({ shareId, socket })),
    sendStreamEvent: vi.fn((stream, type, data) => {
      stream.events = stream.events || []
      stream.events.push({ type, data })
    }),
    stateForRole: vi.fn((state, role) => ({ ...state, role })),
  }
  return { ...baseDeps, ...overrides }
}

function makeSocket() {
  const writes = []
  let destroyed = false
  return {
    write: vi.fn((data) => writes.push(data)),
    destroy: vi.fn(() => { destroyed = true }),
    get writes() { return writes },
    get destroyed() { return destroyed },
  }
}

function makeRequest(url = 'http://localhost/api/groups/test-share/socket', headers = {}) {
  return {
    url,
    headers: {
      'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
      'sec-websocket-protocol': 'test-token',
      ...headers,
    },
  }
}

describe('createSocketUpgradeHandler', () => {
  it('rejects unknown socket path with 404 and destroys socket', () => {
    const deps = makeDeps()
    const handler = createSocketUpgradeHandler(deps)
    const socket = makeSocket()
    const request = makeRequest('http://localhost/api/unknown')

    handler(request, socket)

    expect(socket.destroyed).toBe(true)
    expect(socket.writes.some((w) => w.includes('404'))).toBe(true)
  })

  it('rejects invalid/missing consumed stream token with 401', () => {
    const deps = makeDeps({
      consumeStreamToken: vi.fn(() => null),
    })
    const handler = createSocketUpgradeHandler(deps)
    const socket = makeSocket()
    const request = makeRequest()

    handler(request, socket)

    expect(socket.destroyed).toBe(true)
    expect(socket.writes.some((w) => w.includes('401'))).toBe(true)
  })

  it('valid websocket upgrade writes 101 Switching Protocols, subscribes socket, and sends initial group event', () => {
    const deps = makeDeps()
    const handler = createSocketUpgradeHandler(deps)
    const socket = makeSocket()
    const request = makeRequest()

    handler(request, socket)

    expect(socket.destroyed).toBe(false)
    expect(socket.writes.some((w) => w.includes('101 Switching Protocols'))).toBe(true)
    expect(deps.subscribeGroupSocket).toHaveBeenCalled()
    expect(deps.sendStreamEvent).toHaveBeenCalled()
  })

  it('treasurer participant mismatch rejects 403', () => {
    const deps = makeDeps({
      accessRoleFor: vi.fn(() => 'treasurer'),
      activeTreasurerParticipantId: vi.fn(() => 'p2'),
      consumeStreamToken: vi.fn(() => ({ accessKey: 'treasurer-key', participantId: 'p1' })),
    })
    const handler = createSocketUpgradeHandler(deps)
    const socket = makeSocket()
    const request = makeRequest()

    handler(request, socket)

    expect(socket.destroyed).toBe(true)
    expect(socket.writes.some((w) => w.includes('403'))).toBe(true)
  })
})
