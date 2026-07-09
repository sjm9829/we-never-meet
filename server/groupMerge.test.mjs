import { describe, expect, it } from 'vitest'
import {
  memberUpdateAllowed,
  mergeMemberState,
  mergeOwnerState,
  mergeTreasurerState,
  treasurerUpdateAllowed,
} from './groupMerge.mjs'

function makeParticipant(id, nickname = 'Member', color = '#a9c7e8', leftAt = undefined) {
  return { id, nickname, color, leftAt }
}

function makeAvailability(participantId, date, id = `avail-${participantId}-${date}`) {
  return { id, participantId, date }
}

function makeBaseState(overrides = {}) {
  return {
    shareId: 'test-share',
    ownerKey: 'owner-key',
    ownerParticipantId: 'p1',
    memberKey: 'member-key',
    treasurerKey: 'treasurer-key',
    treasurerParticipantId: undefined,
    name: 'Test Group',
    month: '2024-01',
    settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
    paymentGuide: { bankName: '', accountNumber: '', accountHolder: '', memo: '' },
    blockedNicknameKeys: [],
    participants: [makeParticipant('p1'), makeParticipant('p2')],
    availability: [],
    meetups: [],
    dues: [],
    expenses: [],
    incomes: [],
    specialDays: [],
    dueTargets: [],
    ...overrides,
  }
}

describe('mergeMemberState', () => {
  it('preserves organizer-controlled fields and server-owned month', () => {
    const existing = makeBaseState({
      month: '2024-01',
      name: 'Original Name',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: false },
    })
    const next = makeBaseState({
      month: '2024-02',
      name: 'Changed Name',
      settings: { canTreasurerCopyMemberLink: false, canMembersCopyMemberLink: true },
    })

    const merged = mergeMemberState(existing, next, 'p1', false)

    expect(merged.month).toBe('2024-01')
    expect(merged.name).toBe('Original Name')
    expect(merged.settings).toEqual({ canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: false })
  })

  it('replaces only actor participant availability and preserves others', () => {
    const existing = makeBaseState({
      availability: [
        makeAvailability('p1', '2024-01-01'),
        makeAvailability('p2', '2024-01-01'),
        makeAvailability('p2', '2024-01-02'),
      ],
    })
    const next = makeBaseState({
      availability: [
        makeAvailability('p1', '2024-01-03'),
        makeAvailability('p2', '2024-01-01'),
      ],
    })

    const merged = mergeMemberState(existing, next, 'p1', false)

    const p1Entries = merged.availability.filter((a) => a.participantId === 'p1')
    const p2Entries = merged.availability.filter((a) => a.participantId === 'p2')

    expect(p1Entries.map((a) => a.date)).toEqual(['2024-01-03'])
    expect(p2Entries.map((a) => a.date)).toEqual(['2024-01-01', '2024-01-02'])
  })

  it('allows profile update only for actor when allowActorProfileUpdate is true', () => {
    const existing = makeBaseState({
      participants: [makeParticipant('p1', 'Old Nick'), makeParticipant('p2', 'Member B')],
    })
    const next = makeBaseState({
      participants: [makeParticipant('p1', 'New Nick'), makeParticipant('p2', 'Changed B')],
    })

    const merged = mergeMemberState(existing, next, 'p1', true)

    const p1 = merged.participants.find((p) => p.id === 'p1')
    const p2 = merged.participants.find((p) => p.id === 'p2')

    expect(p1.nickname).toBe('New Nick')
    expect(p2.nickname).toBe('Member B')
  })

  it('does not allow profile update when allowActorProfileUpdate is false', () => {
    const existing = makeBaseState({
      participants: [makeParticipant('p1', 'Old Nick'), makeParticipant('p2', 'Member B')],
    })
    const next = makeBaseState({
      participants: [makeParticipant('p1', 'New Nick'), makeParticipant('p2', 'Changed B')],
    })

    const merged = mergeMemberState(existing, next, 'p1', false)

    const p1 = merged.participants.find((p) => p.id === 'p1')
    const p2 = merged.participants.find((p) => p.id === 'p2')

    expect(p1.nickname).toBe('Old Nick')
    expect(p2.nickname).toBe('Member B')
  })
})

describe('mergeTreasurerState', () => {
  it('accepts meetups, dues, incomes, expenses, specialDays, dueTargets while preserving month', () => {
    const existing = makeBaseState({
      month: '2024-01',
      meetups: [],
      dues: [],
      incomes: [],
      expenses: [],
      specialDays: [],
      dueTargets: [],
    })
    const next = makeBaseState({
      month: '2024-02',
      meetups: [{ id: 'm1', date: '2024-01-15', title: 'Meetup' }],
      dues: [{ id: 'd1', participantId: 'p1', amount: 10000 }],
      incomes: [{ id: 'i1', amount: 20000, date: '2024-01-10', memo: '기타 수입' }],
      expenses: [{ id: 'e1', amount: 5000, memo: 'Food' }],
      specialDays: [{ id: 's1', date: '2024-01-01', title: 'New Year' }],
      dueTargets: [{ participantId: 'p1', monthlyAmount: 10000 }],
    })

    const merged = mergeTreasurerState(existing, next, 'p1', false)

    expect(merged.month).toBe('2024-01')
    expect(merged.meetups).toEqual(next.meetups)
    expect(merged.dues).toEqual(next.dues)
    expect(merged.incomes).toEqual(next.incomes)
    expect(merged.expenses).toEqual(next.expenses)
    expect(merged.specialDays).toEqual(next.specialDays)
    expect(merged.dueTargets).toEqual(next.dueTargets)
  })

  it('merges only acting treasurer availability when actorParticipantId provided', () => {
    const existing = makeBaseState({
      availability: [
        makeAvailability('p1', '2024-01-01'),
        makeAvailability('p2', '2024-01-01'),
      ],
    })
    const next = makeBaseState({
      availability: [
        makeAvailability('p1', '2024-01-02'),
        makeAvailability('p2', '2024-01-03'),
      ],
    })

    const merged = mergeTreasurerState(existing, next, 'p1', false)

    const p1Entries = merged.availability.filter((a) => a.participantId === 'p1')
    const p2Entries = merged.availability.filter((a) => a.participantId === 'p2')

    expect(p1Entries.map((a) => a.date)).toEqual(['2024-01-02'])
    expect(p2Entries.map((a) => a.date)).toEqual(['2024-01-01'])
  })

  it('merges all availability when actorParticipantId is not provided', () => {
    const existing = makeBaseState({
      availability: [makeAvailability('p1', '2024-01-01')],
    })
    const next = makeBaseState({
      availability: [makeAvailability('p2', '2024-01-02')],
    })

    const merged = mergeTreasurerState(existing, next, undefined, false)

    expect(merged.availability.length).toBe(2)
    expect(merged.availability.some((a) => a.participantId === 'p1' && a.date === '2024-01-01')).toBe(true)
    expect(merged.availability.some((a) => a.participantId === 'p2' && a.date === '2024-01-02')).toBe(true)
  })
})

describe('mergeOwnerState', () => {
  it('removes availability for removed participants', () => {
    const existing = makeBaseState({
      participants: [makeParticipant('p1'), makeParticipant('p2'), makeParticipant('p3')],
      availability: [
        makeAvailability('p1', '2024-01-01'),
        makeAvailability('p2', '2024-01-01'),
        makeAvailability('p3', '2024-01-01'),
      ],
    })
    const next = makeBaseState({
      participants: [makeParticipant('p1'), makeParticipant('p3')],
      availability: [
        makeAvailability('p1', '2024-01-01'),
        makeAvailability('p3', '2024-01-01'),
      ],
    })

    const merged = mergeOwnerState(existing, next, 'p1')

    const participantIds = new Set(merged.availability.map((a) => a.participantId))
    expect(participantIds.has('p2')).toBe(false)
    expect(participantIds.has('p1')).toBe(true)
    expect(participantIds.has('p3')).toBe(true)
  })

  it('removes dues for removed participants', () => {
    const existing = makeBaseState({
      participants: [makeParticipant('p1'), makeParticipant('p2')],
      dues: [
        { id: 'd1', participantId: 'p1', amount: 10000 },
        { id: 'd2', participantId: 'p2', amount: 10000 },
      ],
    })
    const next = makeBaseState({
      participants: [makeParticipant('p1')],
      dues: [
        { id: 'd1', participantId: 'p1', amount: 10000 },
      ],
    })

    const merged = mergeOwnerState(existing, next, 'p1')

    const participantIds = new Set(merged.dues.map((d) => d.participantId))
    expect(participantIds.has('p2')).toBe(false)
    expect(participantIds.has('p1')).toBe(true)
  })

  it('preserves server-owned month', () => {
    const existing = makeBaseState({ month: '2024-01' })
    const next = makeBaseState({ month: '2024-02' })

    const merged = mergeOwnerState(existing, next, 'p1')

    expect(merged.month).toBe('2024-01')
  })
})

describe('memberUpdateAllowed', () => {
  it('rejects organizer field changes', () => {
    const existing = makeBaseState({
      name: 'Original',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
      blockedNicknameKeys: [],
    })
    const next = makeBaseState({
      name: 'Changed',
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
      blockedNicknameKeys: [],
    })

    expect(memberUpdateAllowed(existing, next)).toBe(false)
  })

  it('rejects ledger field changes', () => {
    const existing = makeBaseState({
      meetups: [],
      dues: [],
      expenses: [],
      specialDays: [],
    })
    const next = makeBaseState({
      meetups: [{ id: 'm1', date: '2024-01-15', title: 'Meetup' }],
      dues: [],
      expenses: [],
      specialDays: [],
    })

    expect(memberUpdateAllowed(existing, next)).toBe(false)
  })

  it('rejects payment guide changes', () => {
    const existing = makeBaseState({
      paymentGuide: { bankName: '', accountNumber: '', accountHolder: '', memo: '' },
    })
    const next = makeBaseState({
      paymentGuide: { bankName: '은행', accountNumber: '123', accountHolder: '총무', memo: '회비' },
    })

    expect(memberUpdateAllowed(existing, next)).toBe(false)
  })

  it('allows member-safe availability changes', () => {
    const existing = makeBaseState({
      availability: [makeAvailability('p1', '2024-01-01')],
    })
    const next = makeBaseState({
      availability: [makeAvailability('p1', '2024-01-02')],
    })

    expect(memberUpdateAllowed(existing, next)).toBe(true)
  })

  it('allows profile changes', () => {
    const existing = makeBaseState({
      participants: [makeParticipant('p1', 'Old Nick')],
    })
    const next = makeBaseState({
      participants: [makeParticipant('p1', 'New Nick')],
    })

    expect(memberUpdateAllowed(existing, next)).toBe(true)
  })
})

describe('treasurerUpdateAllowed', () => {
  it('rejects owner-only field changes', () => {
    const existing = makeBaseState({
      ownerKey: 'original-owner',
      ownerParticipantId: 'p1',
    })
    const next = makeBaseState({
      ownerKey: 'changed-owner',
      ownerParticipantId: 'p1',
    })

    expect(treasurerUpdateAllowed(existing, next)).toBe(false)
  })

  it('allows ledger-like changes', () => {
    const existing = makeBaseState({
      meetups: [],
      dues: [],
      expenses: [],
      specialDays: [],
      dueTargets: [],
    })
    const next = makeBaseState({
      meetups: [{ id: 'm1', date: '2024-01-15', title: 'Meetup' }],
      dues: [{ id: 'd1', participantId: 'p1', amount: 10000 }],
      expenses: [{ id: 'e1', amount: 5000, memo: 'Food' }],
      specialDays: [{ id: 's1', date: '2024-01-01', title: 'New Year' }],
      dueTargets: [{ participantId: 'p1', monthlyAmount: 10000 }],
    })

    expect(treasurerUpdateAllowed(existing, next)).toBe(true)
  })

  it('rejects name changes', () => {
    const existing = makeBaseState({ name: 'Original' })
    const next = makeBaseState({ name: 'Changed' })

    expect(treasurerUpdateAllowed(existing, next)).toBe(false)
  })

  it('rejects settings changes', () => {
    const existing = makeBaseState({
      settings: { canTreasurerCopyMemberLink: true, canMembersCopyMemberLink: true },
    })
    const next = makeBaseState({
      settings: { canTreasurerCopyMemberLink: false, canMembersCopyMemberLink: true },
    })

    expect(treasurerUpdateAllowed(existing, next)).toBe(false)
  })

  it('rejects payment guide changes', () => {
    const existing = makeBaseState({
      paymentGuide: { bankName: '', accountNumber: '', accountHolder: '', memo: '' },
    })
    const next = makeBaseState({
      paymentGuide: { bankName: '은행', accountNumber: '123', accountHolder: '총무', memo: '회비' },
    })

    expect(treasurerUpdateAllowed(existing, next)).toBe(false)
  })
})
