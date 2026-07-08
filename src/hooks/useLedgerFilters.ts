import { useMemo, useState } from 'react'
import { meetupLabel } from '../lib/calendarUtils'
import type { GroupState, Participant } from '../groupTypes'
import {
  buildLedgerBalanceSnapshots,
  buildMemberDueSummaries,
  buildMemberMonthlyDueMatrix,
  sortDueEntries,
  sortExpenseEntries,
  sortIncomeEntries,
  sortLedgerMeetupRecords,
} from '../lib/ledgerUtils'
import { sortMeetupsByRecentDate } from '../lib/participantUtils'
import { matchesLedgerDate, matchesLedgerQuery, matchesLedgerText, sortIncomeLedgerRows } from '../lib/ledgerFilters'

export type DueLedgerFilters = {
  participantId: string
  month: string
  startDate: string
  endDate: string
  query: string
}

export type ExpenseLedgerFilters = {
  payerName: string
  category: string
  meetupId: string
  month: string
  startDate: string
  endDate: string
  query: string
}

export function useLedgerFilters(group: GroupState, activeParticipants: Participant[]) {
  const [dueFilters, setDueFilters] = useState<DueLedgerFilters>({
    participantId: '',
    month: '',
    startDate: '',
    endDate: '',
    query: '',
  })
  const [expenseFilters, setExpenseFilters] = useState<ExpenseLedgerFilters>({
    payerName: '',
    category: '',
    meetupId: '',
    month: '',
    startDate: '',
    endDate: '',
    query: '',
  })

  const filteredDues = sortDueEntries(
    group.dues.filter((entry) => {
      const member = group.participants.find((participant) => participant.id === entry.participantId)
      return (
        (!dueFilters.participantId || entry.participantId === dueFilters.participantId) &&
        matchesLedgerDate(entry.date, dueFilters.month, dueFilters.startDate, dueFilters.endDate) &&
        matchesLedgerQuery([member?.nickname, entry.date, entry.memo, String(entry.amount)], dueFilters.query)
      )
    }),
    group.participants,
  )
  const filteredIncomes = dueFilters.participantId
    ? []
    : sortIncomeEntries(
        group.incomes.filter((entry) =>
          matchesLedgerDate(entry.date, dueFilters.month, dueFilters.startDate, dueFilters.endDate) &&
          matchesLedgerQuery(['기타 수입', entry.date, entry.memo, String(entry.amount)], dueFilters.query),
        ),
      )
  const filteredIncomeEntryCount = filteredDues.length + filteredIncomes.length
  const totalIncomeEntryCount = group.dues.length + group.incomes.length
  const balanceSnapshots = useMemo(
    () => buildLedgerBalanceSnapshots(group.dues, group.incomes, group.expenses),
    [group.dues, group.incomes, group.expenses],
  )
  const incomeLedgerRows = sortIncomeLedgerRows(filteredDues, filteredIncomes, group.participants, balanceSnapshots)
  const activeDueFilterCount = [
    dueFilters.participantId,
    dueFilters.month,
    dueFilters.startDate,
    dueFilters.endDate,
    dueFilters.query,
  ].filter(Boolean).length
  const filteredExpenses = sortExpenseEntries(
    group.expenses.filter((entry) => {
      const meetup = group.meetups.find((record) => record.id === entry.meetupId)
      return (
        matchesLedgerText(entry.payerName, expenseFilters.payerName) &&
        matchesLedgerText(entry.category, expenseFilters.category) &&
        (!expenseFilters.meetupId || entry.meetupId === expenseFilters.meetupId) &&
        matchesLedgerDate(entry.date, expenseFilters.month, expenseFilters.startDate, expenseFilters.endDate) &&
        matchesLedgerQuery(
          [entry.payerName, entry.date, entry.category, entry.memo, meetupLabel(meetup), String(entry.amount)],
          expenseFilters.query,
        )
      )
    }),
  )
  const expenseLedgerRows = filteredExpenses.map((entry) => ({
    entry,
    balanceAfter: balanceSnapshots.expenses.get(entry.id) ?? 0,
  }))
  const memberDueSummaries = buildMemberDueSummaries(activeParticipants, group.dues, group.dueTargets, group.ownerParticipantId)
  const memberMonthlyDueMatrix = useMemo(
    () => buildMemberMonthlyDueMatrix(activeParticipants, group.dues),
    [activeParticipants, group.dues],
  )
  const recentMeetups = useMemo(() => sortMeetupsByRecentDate(group.meetups), [group.meetups])
  const ledgerMeetups = useMemo(() => sortLedgerMeetupRecords(group.meetups), [group.meetups])

  function resetDueFilters() {
    setDueFilters({ participantId: '', month: '', startDate: '', endDate: '', query: '' })
  }

  function resetExpenseFilters() {
    setExpenseFilters({ payerName: '', category: '', meetupId: '', month: '', startDate: '', endDate: '', query: '' })
  }

  return {
    activeDueFilterCount,
    dueFilters,
    expenseFilters,
    expenseLedgerRows,
    filteredDues,
    filteredExpenses,
    filteredIncomeEntryCount,
    filteredIncomes,
    incomeLedgerRows,
    ledgerMeetups,
    memberDueSummaries,
    memberMonthlyDueMatrix,
    recentMeetups,
    resetDueFilters,
    resetExpenseFilters,
    setDueFilters,
    setExpenseFilters,
    totalIncomeEntryCount,
  }
}
