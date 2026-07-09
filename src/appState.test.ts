import { afterEach, describe, expect, it } from 'vitest'
import {
  defaultGroup,
  parseGroupRoute,
  routeFromHash,
  routeToHash,
  withDefaultGroupFields,
} from './appState'
import { currentMonth } from './lib/calendarUtils'
import type { GroupState, SessionState } from './groupTypes'

const originalWindow = globalThis.window

afterEach(() => {
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
  })
})

function installWindowStub(items: Record<string, string>, hash = '') {
  Object.defineProperty(globalThis, 'window', {
    value: {
      location: { hash },
      localStorage: {
        getItem: (key: string) => items[key] ?? null,
        setItem: () => {},
      },
    },
    configurable: true,
  })
}

describe('app state month selection', () => {
  it('uses the current month for the default sample group display month', () => {
    expect(defaultGroup().month).toBe(currentMonth())
  })

  it('opens the current month instead of a stale saved selected month', () => {
    const group = { ...defaultGroup(), month: '2026-06' }
    const staleSession: SessionState = {
      shareId: group.shareId,
      role: 'member',
      participantId: group.participants[0]?.id,
      view: 'schedule',
      ledgerTab: 'dues',
      selectedMonth: '2026-06',
    }

    installWindowStub({})

    expect(routeFromHash(group, staleSession).selectedMonth).toBe(currentMonth())
  })
})

describe('parseGroupRoute', () => {
  it('returns null for non-#g/ hashes', () => {
    installWindowStub({}, '#some-other-hash')
    expect(parseGroupRoute()).toBeNull()
  })

  it('returns null for empty hash', () => {
    installWindowStub({}, '')
    expect(parseGroupRoute()).toBeNull()
  })

  it('parses shareId from basic hash', () => {
    installWindowStub({}, '#g/test-share/schedule')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.shareId).toBe('test-share')
  })

  it('parses member mode segment', () => {
    installWindowStub({}, '#g/test-share/member-key/schedule')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.mode).toBe('member-key')
    expect(route?.view).toBe('schedule')
  })

  it('parses owner mode segment', () => {
    installWindowStub({}, '#g/test-share/owner-key/manage')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.mode).toBe('owner-key')
    expect(route?.view).toBe('manage')
  })

  it('parses treasurer mode segment', () => {
    installWindowStub({}, '#g/test-share/treasurer-key/ledger/dues')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.mode).toBe('treasurer-key')
    expect(route?.view).toBe('ledger')
    expect(route?.tab).toBe('dues')
  })

  it('parses ledger view with expenses tab', () => {
    installWindowStub({}, '#g/test-share/member-key/ledger/expenses')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.view).toBe('ledger')
    expect(route?.tab).toBe('expenses')
  })

  it('parses ledger view with records tab', () => {
    installWindowStub({}, '#g/test-share/member-key/ledger/records')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.view).toBe('ledger')
    expect(route?.tab).toBe('records')
  })

  it('defaults unknown tab to dues', () => {
    installWindowStub({}, '#g/test-share/member-key/ledger/unknown-tab')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.tab).toBe('dues')
  })

  it('parses seed query parameter', () => {
    installWindowStub({}, '#g/test-share/member-key/schedule?seed=abc123')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.seed).toBe('abc123')
  })

  it('defaults view to schedule when no view segment', () => {
    installWindowStub({}, '#g/test-share')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.view).toBe('schedule')
    expect(route?.mode).toBeUndefined()
  })

  it('defaults tab to dues when no tab segment', () => {
    installWindowStub({}, '#g/test-share/member-key/ledger')
    const route = parseGroupRoute()
    expect(route).not.toBeNull()
    expect(route?.tab).toBe('dues')
  })
})

describe('routeToHash', () => {
  it('builds owner hash with schedule view', () => {
    const group = defaultGroup()
    const session: SessionState = {
      shareId: group.shareId,
      role: 'owner',
      view: 'schedule',
      ledgerTab: 'dues',
    }
    const hash = routeToHash(group, session)
    expect(hash).toBe(`#g/${group.shareId}/${group.ownerKey}/schedule`)
  })

  it('builds member hash with schedule view', () => {
    const group = defaultGroup()
    const session: SessionState = {
      shareId: group.shareId,
      role: 'member',
      view: 'schedule',
      ledgerTab: 'dues',
    }
    const hash = routeToHash(group, session)
    expect(hash).toBe(`#g/${group.shareId}/${group.memberKey}/schedule`)
  })

  it('builds treasurer hash with schedule view', () => {
    const group = defaultGroup()
    const session: SessionState = {
      shareId: group.shareId,
      role: 'treasurer',
      view: 'schedule',
      ledgerTab: 'dues',
    }
    const hash = routeToHash(group, session)
    expect(hash).toBe(`#g/${group.shareId}/${group.treasurerKey}/schedule`)
  })

  it('builds hash with manage view', () => {
    const group = defaultGroup()
    const session: SessionState = {
      shareId: group.shareId,
      role: 'owner',
      view: 'manage',
      ledgerTab: 'dues',
    }
    const hash = routeToHash(group, session)
    expect(hash).toBe(`#g/${group.shareId}/${group.ownerKey}/manage`)
  })

  it('builds hash with ledger view and dues tab', () => {
    const group = defaultGroup()
    const session: SessionState = {
      shareId: group.shareId,
      role: 'member',
      view: 'ledger',
      ledgerTab: 'dues',
    }
    const hash = routeToHash(group, session)
    expect(hash).toBe(`#g/${group.shareId}/${group.memberKey}/ledger/dues`)
  })

  it('builds hash with ledger view and expenses tab', () => {
    const group = defaultGroup()
    const session: SessionState = {
      shareId: group.shareId,
      role: 'member',
      view: 'ledger',
      ledgerTab: 'expenses',
    }
    const hash = routeToHash(group, session)
    expect(hash).toBe(`#g/${group.shareId}/${group.memberKey}/ledger/expenses`)
  })
})

describe('routeFromHash', () => {
  it('maps owner key to owner role', () => {
    const group = defaultGroup()
    installWindowStub({}, `#g/${group.shareId}/${group.ownerKey}/schedule`)
    const session = routeFromHash(group)
    expect(session.role).toBe('owner')
  })

  it('maps treasurer key to treasurer role', () => {
    const group = defaultGroup()
    installWindowStub({}, `#g/${group.shareId}/${group.treasurerKey}/schedule`)
    const session = routeFromHash(group)
    expect(session.role).toBe('treasurer')
  })

  it('maps unknown key to member role', () => {
    const group = defaultGroup()
    installWindowStub({}, `#g/${group.shareId}/unknown-key/schedule`)
    const session = routeFromHash(group)
    expect(session.role).toBe('member')
  })

  it('downgrades manage view to schedule for non-owner', () => {
    const group = defaultGroup()
    installWindowStub({}, `#g/${group.shareId}/${group.memberKey}/manage`)
    const session = routeFromHash(group)
    expect(session.view).toBe('schedule')
  })

  it('keeps manage view for owner', () => {
    const group = defaultGroup()
    installWindowStub({}, `#g/${group.shareId}/${group.ownerKey}/manage`)
    const session = routeFromHash(group)
    expect(session.view).toBe('manage')
  })

  it('preserves saved participantId when shareId matches', () => {
    const group = defaultGroup()
    const savedSession: SessionState = {
      shareId: group.shareId,
      role: 'member',
      participantId: 'saved-participant-id',
      view: 'schedule',
      ledgerTab: 'dues',
      selectedMonth: currentMonth(),
    }
    installWindowStub({}, `#g/${group.shareId}/${group.memberKey}/schedule`)
    const session = routeFromHash(group, savedSession)
    expect(session.participantId).toBe('saved-participant-id')
  })

  it('clears saved participantId when shareId does not match', () => {
    const group = defaultGroup()
    const savedSession: SessionState = {
      shareId: 'different-share-id',
      role: 'member',
      participantId: 'saved-participant-id',
      view: 'schedule',
      ledgerTab: 'dues',
      selectedMonth: currentMonth(),
    }
    installWindowStub({}, `#g/${group.shareId}/${group.memberKey}/schedule`)
    const session = routeFromHash(group, savedSession)
    expect(session.participantId).toBeUndefined()
  })

})

describe('withDefaultGroupFields', () => {
  it('fills missing settings', () => {
    const partial = {
      ...defaultGroup(),
      settings: undefined,
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.settings).toBeDefined()
    expect(result.settings.canTreasurerCopyMemberLink).toBe(true)
  })

  it('fills missing arrays', () => {
    const partial = {
      ...defaultGroup(),
      incomes: undefined,
      blockedNicknameKeys: undefined,
      dueTargets: undefined,
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.incomes).toEqual([])
    expect(result.blockedNicknameKeys).toEqual([])
    expect(result.dueTargets).toEqual([])
  })

  it('drops invalid treasurer participant id', () => {
    const partial = {
      ...defaultGroup(),
      treasurerParticipantId: 'non-existent-id',
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.treasurerParticipantId).toBeUndefined()
  })

  it('keeps valid treasurer participant id', () => {
    const partial = {
      ...defaultGroup(),
      treasurerParticipantId: defaultGroup().participants[0].id,
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.treasurerParticipantId).toBe(defaultGroup().participants[0].id)
  })

  it('normalizes due target amounts by rounding', () => {
    const partial = {
      ...defaultGroup(),
      dueTargets: [
        { participantId: defaultGroup().participants[0].id, monthlyAmount: 10000.9 },
      ],
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.dueTargets[0].monthlyAmount).toBe(10001)
  })

  it('removes duplicate due targets', () => {
    const partial = {
      ...defaultGroup(),
      dueTargets: [
        { participantId: defaultGroup().participants[0].id, monthlyAmount: 10000 },
        { participantId: defaultGroup().participants[0].id, monthlyAmount: 20000 },
      ],
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.dueTargets.length).toBe(1)
    expect(result.dueTargets[0].monthlyAmount).toBe(10000)
  })

  it('removes due targets for non-participants', () => {
    const partial = {
      ...defaultGroup(),
      dueTargets: [
        { participantId: 'non-existent', monthlyAmount: 10000 },
      ],
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.dueTargets).toEqual([])
  })

  it('removes zero and negative due target amounts', () => {
    const partial = {
      ...defaultGroup(),
      dueTargets: [
        { participantId: defaultGroup().participants[0].id, monthlyAmount: 0 },
        { participantId: defaultGroup().participants[1].id, monthlyAmount: -100 },
      ],
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.dueTargets).toEqual([])
  })

  it('fills missing paymentGuide with empty string fields', () => {
    const partial = {
      ...defaultGroup(),
      paymentGuide: undefined,
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.paymentGuide.bankName).toBe('')
    expect(result.paymentGuide.accountNumber).toBe('')
    expect(result.paymentGuide.accountHolder).toBe('')
    expect(result.paymentGuide.memo).toBe('')
  })

  it('trims paymentGuide text fields', () => {
    const partial = {
      ...defaultGroup(),
      paymentGuide: {
        bankName: '  Bank  ',
        accountNumber: '  123  ',
        accountHolder: '  Name  ',
        memo: '  Memo  ',
      },
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.paymentGuide.bankName).toBe('Bank')
    expect(result.paymentGuide.accountNumber).toBe('123')
    expect(result.paymentGuide.accountHolder).toBe('Name')
    expect(result.paymentGuide.memo).toBe('Memo')
  })

  it('resets stale sample-group when participants have non-generic nickname', () => {
    const partial = {
      ...defaultGroup(),
      participants: [
        { id: 'p-a', nickname: 'John', color: '#a9c7e8' },
      ],
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.participants[0].nickname).toBe('멤버 A')
  })

  it('resets stale sample-group when special days include birthday', () => {
    const partial = {
      ...defaultGroup(),
      specialDays: [
        { id: 's-1', date: '2026-06-18', title: '멤버 A 생일', place: '', memo: '', repeatsYearly: false },
      ],
    } as Partial<GroupState>
    const result = withDefaultGroupFields(partial)
    expect(result.specialDays[0].title).toBe('샘플 기념일')
  })
})
