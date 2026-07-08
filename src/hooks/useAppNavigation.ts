import { useCallback } from 'react'
import type { LedgerTab, SessionState, View } from '../groupTypes'
import { routeToHash } from '../appState'
import { isMonth } from '../lib/calendarUtils'
import { loadInitialGroup, saveSession } from '../services/localPersistence'
import type { MobileScheduleTool } from '../views/ScheduleView'

interface UseAppNavigationProps {
  group: ReturnType<typeof loadInitialGroup>
  session: SessionState
  setSession: (next: SessionState) => void
  setSelectedMonth: (month: string) => void
  setLinkMenuOpen: (open: boolean) => void
  setProfileMenuOpen: (open: boolean) => void
  setMobileMenuOpen: (open: boolean) => void
  setMobileScheduleTool: (tool: MobileScheduleTool) => void
}

export function useAppNavigation({
  group,
  session,
  setSession,
  setSelectedMonth,
  setLinkMenuOpen,
  setProfileMenuOpen,
  setMobileMenuOpen,
  setMobileScheduleTool,
}: UseAppNavigationProps) {
  const updateSession = useCallback(
    (next: SessionState) => {
      setSession(next)
      saveSession(next)
      window.history.replaceState(null, '', routeToHash(group, next))
    },
    [group, setSession],
  )

  const changeView = useCallback(
    (view: View) => {
      setLinkMenuOpen(false)
      setProfileMenuOpen(false)
      setMobileMenuOpen(false)
      setMobileScheduleTool(null)
      updateSession({ ...session, view })
    },
    [setLinkMenuOpen, setProfileMenuOpen, setMobileMenuOpen, setMobileScheduleTool, session, updateSession],
  )

  const openMobileScheduleTool = useCallback(
    (tool: Exclude<MobileScheduleTool, null>) => {
      setLinkMenuOpen(false)
      setProfileMenuOpen(false)
      setMobileMenuOpen(false)
      setMobileScheduleTool(tool)
      updateSession({ ...session, view: 'schedule' })
    },
    [setLinkMenuOpen, setProfileMenuOpen, setMobileMenuOpen, setMobileScheduleTool, session, updateSession],
  )

  const changeLedgerTab = useCallback(
    (ledgerTab: LedgerTab) => {
      updateSession({ ...session, view: 'ledger', ledgerTab })
    },
    [session, updateSession],
  )

  const changeMonth = useCallback(
    (month: string) => {
      if (!isMonth(month)) return
      setSelectedMonth(month)
      updateSession({ ...session, selectedMonth: month })
    },
    [session, setSelectedMonth, updateSession],
  )

  return {
    updateSession,
    changeView,
    openMobileScheduleTool,
    changeLedgerTab,
    changeMonth,
  }
}
