import { describe, expect, it } from 'vitest'
import {
  accessRoleFor,
  activeTreasurerParticipantId,
  normalizeDueTargets,
  normalizeState,
  stateForRole,
} from './groupState.mjs'

function makeRow(overrides = {}) {
  return {
    owner_key: 'owner-key',
    member_key: 'member-key',
    treasurer_key: 'treasurer-key',
    state: JSON.stringify({
      shareId: 'test-share',
      ownerKey: 'owner-key',
      ownerParticipantId: 'p1',
      memberKey: 'member-key',
      treasurerKey: 'treasurer-key',
      name: 'Test Group',
      month: '2024-01',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
      paymentGuide: { bankName: '', accountNumber: '', accountHolder: '', memo: '' },
      blockedNicknameKeys: [],
      participants: [{ id: 'p1', nickname: 'Member', color: '#a9c7e8' }],
      availability: [],
      meetups: [],
      dues: [],
      expenses: [],
      incomes: [],
      specialDays: [],
      dueTargets: [],
      ...overrides,
    }),
    ...overrides,
  }
}

function makeParticipant(id, nickname = 'Member', leftAt = undefined) {
  return { id, nickname, color: '#a9c7e8', leftAt }
}

describe('normalizeState', () => {
  it('restores keys from DB row for non-owner role', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)
    state.ownerKey = 'hacked-owner'
    state.memberKey = 'hacked-member'
    state.treasurerKey = 'hacked-treasurer'

    const normalized = normalizeState(row, state, 'member')

    expect(normalized.ownerKey).toBe('owner-key')
    expect(normalized.memberKey).toBe('member-key')
    expect(normalized.treasurerKey).toBe('treasurer-key')
  })

  it('keeps payload keys for owner role', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)
    state.ownerKey = 'new-owner-key'
    state.memberKey = 'new-member-key'
    state.treasurerKey = 'new-treasurer-key'

    const normalized = normalizeState(row, state, 'owner')

    expect(normalized.ownerKey).toBe('new-owner-key')
    expect(normalized.memberKey).toBe('new-member-key')
    expect(normalized.treasurerKey).toBe('new-treasurer-key')
  })

  it('supplies defaults and clears invalid treasurerParticipantId', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)
    state.settings = undefined
    state.paymentGuide = undefined
    state.blockedNicknameKeys = undefined
    state.incomes = undefined
    state.dueTargets = undefined
    state.treasurerParticipantId = 'non-existent-id'

    const normalized = normalizeState(row, state, 'owner')

    expect(normalized.settings).toEqual({ canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true })
    expect(normalized.paymentGuide).toEqual({ bankName: '', accountNumber: '', accountHolder: '', memo: '' })
    expect(normalized.blockedNicknameKeys).toEqual([])
    expect(normalized.incomes).toEqual([])
    expect(normalized.dueTargets).toEqual([])
    expect(normalized.treasurerParticipantId).toBeUndefined()
  })

  it('normalizes payment guide text fields', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)
    state.paymentGuide = {
      bankName: '  우리은행  ',
      accountNumber: '  123-456  ',
      accountHolder: '  총무  ',
      memo: '  닉네임으로 입금  ',
    }

    const normalized = normalizeState(row, state, 'owner')

    expect(normalized.paymentGuide).toEqual({
      bankName: '우리은행',
      accountNumber: '123-456',
      accountHolder: '총무',
      memo: '닉네임으로 입금',
    })
  })
})

describe('normalizeDueTargets', () => {
  it('drops unknown participants', () => {
    const participants = [makeParticipant('p1')]
    const targets = [
      { participantId: 'p1', monthlyAmount: 10000 },
      { participantId: 'unknown', monthlyAmount: 5000 },
    ]

    const result = normalizeDueTargets(targets, participants)

    expect(result).toHaveLength(1)
    expect(result[0].participantId).toBe('p1')
  })

  it('de-duplicates by participant', () => {
    const participants = [makeParticipant('p1')]
    const targets = [
      { participantId: 'p1', monthlyAmount: 10000 },
      { participantId: 'p1', monthlyAmount: 20000 },
    ]

    const result = normalizeDueTargets(targets, participants)

    expect(result).toHaveLength(1)
    expect(result[0].monthlyAmount).toBe(10000)
  })

  it('rounds amounts and clamps invalid/negative to 0', () => {
    const participants = [makeParticipant('p1'), makeParticipant('p2'), makeParticipant('p3')]
    const targets = [
      { participantId: 'p1', monthlyAmount: 10000.9 },
      { participantId: 'p2', monthlyAmount: -5000 },
      { participantId: 'p3', monthlyAmount: 'invalid' },
    ]

    const result = normalizeDueTargets(targets, participants)

    expect(result[0].monthlyAmount).toBe(10001)
    expect(result[1].monthlyAmount).toBe(0)
    expect(result[2].monthlyAmount).toBe(0)
  })
})

describe('accessRoleFor', () => {
  it('returns owner when owner key matches', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)

    expect(accessRoleFor(row, state, 'owner-key')).toBe('owner')
  })

  it('returns treasurer when treasurer key matches and active treasurer exists', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)
    state.treasurerParticipantId = 'p1'

    expect(accessRoleFor(row, state, 'treasurer-key')).toBe('treasurer')
  })

  it('does not return treasurer when no active treasurer participant exists', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)
    state.treasurerParticipantId = 'non-existent'

    expect(accessRoleFor(row, state, 'treasurer-key')).toBe(null)
  })

  it('returns member when member key matches', () => {
    const row = makeRow()
    const state = JSON.parse(row.state)

    expect(accessRoleFor(row, state, 'member-key')).toBe('member')
  })
})

describe('stateForRole', () => {
  it('hides ownerKey and treasurerKey for member role', () => {
    const state = {
      shareId: 'test',
      ownerKey: 'owner-key',
      memberKey: 'member-key',
      treasurerKey: 'treasurer-key',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
    }

    const visible = stateForRole(state, 'member')

    expect(visible.ownerKey).toBeUndefined()
    expect(visible.treasurerKey).toBeUndefined()
    expect(visible.memberKey).toBe('member-key')
  })

  it('hides ownerKey for treasurer role', () => {
    const state = {
      shareId: 'test',
      ownerKey: 'owner-key',
      memberKey: 'member-key',
      treasurerKey: 'treasurer-key',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
    }

    const visible = stateForRole(state, 'treasurer')

    expect(visible.ownerKey).toBeUndefined()
    expect(visible.treasurerKey).toBe('treasurer-key')
  })

  it('keeps memberKey for members even when copy policy is disabled', () => {
    const state = {
      shareId: 'test',
      ownerKey: 'owner-key',
      memberKey: 'member-key',
      treasurerKey: 'treasurer-key',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: false },
    }

    const visible = stateForRole(state, 'member')

    expect(visible.memberKey).toBe('member-key')
  })
})

describe('activeTreasurerParticipantId', () => {
  it('ignores left/inactive treasurer participants', () => {
    const state = {
      participants: [
        { id: 'p1', nickname: 'Member', color: '#a9c7e8', leftAt: '2024-01-01' },
      ],
      treasurerParticipantId: 'p1',
    }

    expect(activeTreasurerParticipantId(state)).toBeUndefined()
  })

  it('returns id when treasurer participant is active', () => {
    const state = {
      participants: [
        { id: 'p1', nickname: 'Member', color: '#a9c7e8' },
      ],
      treasurerParticipantId: 'p1',
    }

    expect(activeTreasurerParticipantId(state)).toBe('p1')
  })
})
