import { afterEach, describe, expect, it } from 'vitest'
import { currentMonth, defaultGroup, groupSessionPrefix, routeFromHash, sessionKey } from './appState'
import type { SessionState } from './groupTypes'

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
