import type { ExpenseEntry, IncomeEntry, LedgerEntry, MemberDueTarget, MeetupRecord, Participant } from '../groupTypes'

const koreanCollator = new Intl.Collator('ko-KR', { numeric: true, sensitivity: 'base' })

export type LedgerBalanceSnapshots = {
  dues: Map<string, number>
  incomes: Map<string, number>
  expenses: Map<string, number>
}

export type MemberMonthlyDueRow = {
  kind: 'month' | 'yearTotal'
  label: string
  year: string
  month?: string
  amounts: Record<string, number>
  totalAmount: number
}

export type MemberMonthlyDueMatrix = {
  rows: MemberMonthlyDueRow[]
  totals: Record<string, number>
  grandTotal: number
}

export function sortLedgerMeetupRecords(meetups: MeetupRecord[]) {
  return meetups
    .map((meetup, index) => ({ meetup, index }))
    .sort((left, right) => {
      const dateOrder = compareDateDescending(left.meetup.date, right.meetup.date)
      if (dateOrder !== 0) return dateOrder
      return koreanCollator.compare(left.meetup.title, right.meetup.title) || left.index - right.index
    })
    .map(({ meetup }) => meetup)
}

export function sortDueEntries(entries: LedgerEntry[], participants: Participant[]) {
  const nicknameById = new Map(participants.map((participant) => [participant.id, participant.nickname]))
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const dateOrder = compareDateDescending(left.entry.date, right.entry.date)
      if (dateOrder !== 0) return dateOrder
      const amountOrder = right.entry.amount - left.entry.amount
      if (amountOrder !== 0) return amountOrder
      const leftNickname = nicknameById.get(left.entry.participantId) ?? ''
      const rightNickname = nicknameById.get(right.entry.participantId) ?? ''
      return koreanCollator.compare(leftNickname, rightNickname) || left.index - right.index
    })
    .map(({ entry }) => entry)
}

export function sortExpenseEntries(entries: ExpenseEntry[]) {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const dateOrder = compareDateDescending(left.entry.date, right.entry.date)
      if (dateOrder !== 0) return dateOrder
      const amountOrder = left.entry.amount - right.entry.amount
      if (amountOrder !== 0) return amountOrder
      return koreanCollator.compare(left.entry.payerName, right.entry.payerName) || left.index - right.index
    })
    .map(({ entry }) => entry)
}

export function sortIncomeEntries(entries: IncomeEntry[]) {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const dateOrder = compareDateDescending(left.entry.date, right.entry.date)
      if (dateOrder !== 0) return dateOrder
      const amountOrder = right.entry.amount - left.entry.amount
      if (amountOrder !== 0) return amountOrder
      return left.index - right.index
    })
    .map(({ entry }) => entry)
}

export function buildMemberDueSummaries(
  participants: Participant[],
  dues: LedgerEntry[],
  dueTargets: MemberDueTarget[] = [],
  ownerParticipantId?: string,
) {
  const activeParticipantIds = new Set(participants.map((participant) => participant.id))
  const paidAmountByParticipantId = new Map<string, number>()
  const targetByParticipantId = new Map(
    dueTargets.flatMap((target) => (target.monthlyAmount > 0 ? [[target.participantId, target.monthlyAmount]] : [])),
  )
  const fallbackOwnerParticipantId = activeParticipantIds.has(ownerParticipantId ?? '')
    ? ownerParticipantId
    : participants[0]?.id

  dues.forEach((entry) => {
    if (!activeParticipantIds.has(entry.participantId)) return

    const month = entry.date.slice(0, 7)
    if (!isMonth(month)) return
    paidAmountByParticipantId.set(entry.participantId, (paidAmountByParticipantId.get(entry.participantId) ?? 0) + entry.amount)
  })

  const ownerPaidAmount = fallbackOwnerParticipantId ? (paidAmountByParticipantId.get(fallbackOwnerParticipantId) ?? 0) : 0
  return participants.map((participant) => {
    const paidAmount = paidAmountByParticipantId.get(participant.id) ?? 0
    const explicitTargetAmount = targetByParticipantId.get(participant.id)
    const targetAmount = explicitTargetAmount ?? ownerPaidAmount
    const unpaidAmount = Math.max(0, targetAmount - paidAmount)

    return { participant, paidAmount, unpaidAmount, targetAmount, explicitTargetAmount }
  })
}

export function buildLedgerBalanceSnapshots(
  dues: LedgerEntry[],
  incomes: IncomeEntry[],
  expenses: ExpenseEntry[],
): LedgerBalanceSnapshots {
  const snapshots: LedgerBalanceSnapshots = {
    dues: new Map(),
    incomes: new Map(),
    expenses: new Map(),
  }
  const transactions = [
    ...dues.map((entry, index) => ({
      id: entry.id,
      type: 'due' as const,
      date: entry.date,
      amount: entry.amount,
      order: index,
    })),
    ...incomes.map((entry, index) => ({
      id: entry.id,
      type: 'income' as const,
      date: entry.date,
      amount: entry.amount,
      order: index,
    })),
    ...expenses.map((entry, index) => ({
      id: entry.id,
      type: 'expense' as const,
      date: entry.date,
      amount: -entry.amount,
      order: index,
    })),
  ].sort((left, right) => {
    const dateOrder = left.date.localeCompare(right.date)
    if (dateOrder !== 0) return dateOrder
    const typeOrder = transactionTypeOrder(left.type) - transactionTypeOrder(right.type)
    if (typeOrder !== 0) return typeOrder
    const amountOrder = compareTransactionAmounts(left, right)
    if (amountOrder !== 0) return amountOrder
    return left.order - right.order
  })

  let balance = 0
  transactions.forEach((transaction) => {
    balance += transaction.amount
    if (transaction.type === 'due') snapshots.dues.set(transaction.id, balance)
    if (transaction.type === 'income') snapshots.incomes.set(transaction.id, balance)
    if (transaction.type === 'expense') snapshots.expenses.set(transaction.id, balance)
  })

  return snapshots
}

export type ExpenseSplitSummary = {
  label: string
  names: string[]
  participantIds: string[]
}

export function resolveExpenseSplitParticipantIds(
  entry: Pick<ExpenseEntry, 'splitParticipantIds'>,
  activeParticipants: Participant[],
): string[] {
  const activeIds = activeParticipants.map((participant) => participant.id)
  if (!entry.splitParticipantIds || entry.splitParticipantIds.length === 0) {
    return activeIds
  }
  const activeSet = new Set(activeIds)
  const deduped: string[] = []
  const seen = new Set<string>()
  entry.splitParticipantIds.forEach((participantId) => {
    if (activeSet.has(participantId) && !seen.has(participantId)) {
      seen.add(participantId)
      deduped.push(participantId)
    }
  })
  return deduped
}

export function summarizeExpenseSplit(
  entry: Pick<ExpenseEntry, 'splitParticipantIds'>,
  activeParticipants: Participant[],
): ExpenseSplitSummary {
  const participantIds = resolveExpenseSplitParticipantIds(entry, activeParticipants)
  const nicknameById = new Map(activeParticipants.map((participant) => [participant.id, participant.nickname]))
  const names = participantIds.map((id) => nicknameById.get(id) ?? '').filter(Boolean)
  const activeCount = activeParticipants.length
  if (participantIds.length === 0) {
    return { label: '정산 없음', names, participantIds }
  }
  if (activeCount > 0 && participantIds.length === activeCount) {
    return { label: '정산 전원', names, participantIds }
  }
  return { label: `정산 ${participantIds.length}명`, names, participantIds }
}

export function normalizeExpenseSplitParticipantIds(
  selectedIds: string[],
  activeParticipants: Participant[],
): string[] | undefined {
  const activeIds = new Set(activeParticipants.map((participant) => participant.id))
  const deduped: string[] = []
  const seen = new Set<string>()
  selectedIds.forEach((id) => {
    if (activeIds.has(id) && !seen.has(id)) {
      seen.add(id)
      deduped.push(id)
    }
  })
  if (deduped.length === 0) return undefined
  if (deduped.length === activeParticipants.length) return undefined
  return deduped
}

export function buildMemberMonthlyDueMatrix(
  participants: Participant[],
  dues: LedgerEntry[],
): MemberMonthlyDueMatrix {
  const participantIds = participants.map((participant) => participant.id)
  const participantIdSet = new Set(participantIds)
  const totals = Object.fromEntries(participantIds.map((participantId) => [participantId, 0]))
  const amountsByMonth = new Map<string, Record<string, number>>()

  dues.forEach((entry) => {
    if (!participantIdSet.has(entry.participantId)) return
    const month = entry.date.slice(0, 7)
    if (!isMonth(month)) return

    const monthAmounts = amountsByMonth.get(month) ?? Object.fromEntries(participantIds.map((participantId) => [participantId, 0]))
    monthAmounts[entry.participantId] = (monthAmounts[entry.participantId] ?? 0) + entry.amount
    totals[entry.participantId] = (totals[entry.participantId] ?? 0) + entry.amount
    amountsByMonth.set(month, monthAmounts)
  })

  const months = monthRange([...amountsByMonth.keys()])
  const rows: MemberMonthlyDueRow[] = []

  groupMonthsByYear(months).forEach((yearMonths, year) => {
    yearMonths.forEach((month) => {
      const amounts = amountsByMonth.get(month) ?? Object.fromEntries(participantIds.map((participantId) => [participantId, 0]))
      rows.push({
        kind: 'month',
        label: month,
        year,
        month,
        amounts,
        totalAmount: sumParticipantAmounts(participantIds, amounts),
      })
    })

    const yearAmounts = Object.fromEntries(participantIds.map((participantId) => [participantId, 0]))
    yearMonths.forEach((month) => {
      const amounts = amountsByMonth.get(month)
      participantIds.forEach((participantId) => {
        yearAmounts[participantId] += amounts?.[participantId] ?? 0
      })
    })
    rows.push({
      kind: 'yearTotal',
      label: `${year} 합계`,
      year,
      amounts: yearAmounts,
      totalAmount: sumParticipantAmounts(participantIds, yearAmounts),
    })
  })

  return {
    rows,
    totals,
    grandTotal: sumParticipantAmounts(participantIds, totals),
  }
}

function compareDateDescending(leftDate?: string, rightDate?: string) {
  return (rightDate || '').localeCompare(leftDate || '')
}

function isMonth(value: string) {
  return /^\d{4}-\d{2}$/.test(value)
}

function transactionTypeOrder(type: 'due' | 'income' | 'expense') {
  if (type === 'due') return 0
  if (type === 'income') return 1
  return 2
}

function compareTransactionAmounts(
  left: { type: 'due' | 'income' | 'expense'; amount: number },
  right: { type: 'due' | 'income' | 'expense'; amount: number },
) {
  if (left.type === 'expense' && right.type === 'expense') return Math.abs(left.amount) - Math.abs(right.amount)
  if (left.type === 'due' && right.type === 'due') return right.amount - left.amount
  if (left.type === 'income' && right.type === 'income') return right.amount - left.amount
  return 0
}

function monthRange(months: string[]) {
  const sortedMonths = months.filter(isMonth).sort()
  const firstMonth = sortedMonths[0]
  const lastMonth = sortedMonths.at(-1)
  if (!firstMonth || !lastMonth) return []

  const range: string[] = []
  let [year, month] = firstMonth.split('-').map(Number)
  const [lastYear, lastMonthNumber] = lastMonth.split('-').map(Number)

  while (year < lastYear || (year === lastYear && month <= lastMonthNumber)) {
    range.push(`${year}-${String(month).padStart(2, '0')}`)
    month += 1
    if (month > 12) {
      year += 1
      month = 1
    }
  }

  return range
}

function groupMonthsByYear(months: string[]) {
  return months.reduce((grouped, month) => {
    const year = month.slice(0, 4)
    const yearMonths = grouped.get(year) ?? []
    yearMonths.push(month)
    grouped.set(year, yearMonths)
    return grouped
  }, new Map<string, string[]>())
}

function sumParticipantAmounts(participantIds: string[], amounts: Record<string, number>) {
  return participantIds.reduce((total, participantId) => total + (amounts[participantId] ?? 0), 0)
}
