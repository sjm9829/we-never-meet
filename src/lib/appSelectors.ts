import type { GroupState, Participant } from '../groupTypes'

export function buildLedgerTotals(group: GroupState) {
  const duesTotal = group.dues.reduce((total, entry) => total + entry.amount, 0)
  const incomeTotal = group.incomes.reduce((total, entry) => total + entry.amount, 0)
  const ledgerIncomeTotal = duesTotal + incomeTotal
  const expenseTotal = group.expenses.reduce((total, entry) => total + entry.amount, 0)

  return {
    balance: ledgerIncomeTotal - expenseTotal,
    duesTotal,
    expenseTotal,
    incomeTotal,
    ledgerIncomeTotal,
  }
}

export function buildParticipantStats(group: GroupState, activeParticipants: Participant[], selectedMonth: string) {
  const monthlyAvailability = group.availability.filter((entry) => entry.date.startsWith(selectedMonth))

  return activeParticipants.map((member) => ({
    participant: member,
    count: monthlyAvailability.filter((entry) => entry.participantId === member.id).length,
    dues: group.dues
      .filter((entry) => entry.participantId === member.id)
      .reduce((total, entry) => total + entry.amount, 0),
  }))
}
