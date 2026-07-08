import { afterEach, describe, expect, it } from 'vitest'
import {
  buildCalendarCells,
  currentMonth,
  defaultGroup,
  groupSessionPrefix,
  monthsBetween,
  parseGroupRoute,
  routeFromHash,
  routeToHash,
  sessionKey,
  shiftMonth,
  withDefaultGroupFields,
} from './appState'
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

    installWindowStub({
      [`${groupSessionPrefix}${group.shareId}`]: JSON.stringify(staleSession),
      [sessionKey]: JSON.stringify(staleSession),
    })

    expect(routeFromHash(group).selectedMonth).toBe(currentMonth())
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
})

describe('calendar and month helpers', () => {
  describe('buildCalendarCells', () => {
    it('includes full Sunday-Saturday grid with padding for April 2026', () => {
      const cells = buildCalendarCells('2026-04')
      expect(cells.length).toBeGreaterThan(0)
      
      // First cell should be Sunday
      expect(cells[0].weekday).toBe(0)
      
      // Last cell should be Saturday
      expect(cells[cells.length - 1].weekday).toBe(6)
      
      // Count current-month cells (April days)
      const currentMonthCells = cells.filter(c => c.isCurrentMonth)
      expect(currentMonthCells.length).toBe(30)
      
      // All current-month cells should have correct dates
      const aprDates = currentMonthCells.map(c => c.date)
      expect(aprDates[0]).toBe('2026-04-01')
      expect(aprDates[29]).toBe('2026-04-30')
      
      // Verify padding cells exist and are marked correctly
      const marCells = cells.filter(c => c.date.startsWith('2026-03'))
      const mayCells = cells.filter(c => c.date.startsWith('2026-05'))
      
      expect(marCells.length).toBeGreaterThan(0)
      expect(mayCells.length).toBeGreaterThan(0)
      
      marCells.forEach(c => expect(c.isCurrentMonth).toBe(false))
      mayCells.forEach(c => expect(c.isCurrentMonth).toBe(false))
    })
  })

  describe('shiftMonth', () => {
    it('shifts forward within same year', () => {
      expect(shiftMonth('2026-01', 1)).toBe('2026-02')
      expect(shiftMonth('2026-06', 3)).toBe('2026-09')
    })

    it('shifts backward within same year', () => {
      expect(shiftMonth('2026-12', -1)).toBe('2026-11')
      expect(shiftMonth('2026-06', -3)).toBe('2026-03')
    })

    it('crosses year boundary forward', () => {
      expect(shiftMonth('2026-11', 2)).toBe('2027-01')
      expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    })

    it('crosses year boundary backward', () => {
      expect(shiftMonth('2026-02', -2)).toBe('2025-12')
      expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    })

    it('handles zero offset', () => {
      expect(shiftMonth('2026-06', 0)).toBe('2026-06')
    })
  })

  describe('monthsBetween', () => {
    it('returns inclusive months', () => {
      const months = monthsBetween('2026-01', '2026-03')
      expect(months).toEqual(['2026-01', '2026-02', '2026-03'])
    })

    it('returns single month for same start and end', () => {
      const months = monthsBetween('2026-06', '2026-06')
      expect(months).toEqual(['2026-06'])
    })

    it('returns [] for reversed ranges', () => {
      const months = monthsBetween('2026-06', '2026-01')
      expect(months).toEqual([])
    })

    it('returns [] for invalid inputs', () => {
      expect(monthsBetween('invalid', '2026-01')).toEqual([])
      expect(monthsBetween('2026-01', 'invalid')).toEqual([])
      expect(monthsBetween('', '')).toEqual([])
    })

    it('returns [] for ranges over 36 months', () => {
      const months = monthsBetween('2026-01', '2029-02')
      expect(months).toEqual([])
    })

    it('crosses year boundary', () => {
      const months = monthsBetween('2026-11', '2027-02')
      expect(months).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
    })
  })
})
