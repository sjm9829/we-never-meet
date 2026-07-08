import type { IncomeEntry, LedgerEntry, Participant } from '../groupTypes'
import type { buildLedgerBalanceSnapshots } from '../lib/ledgerUtils'
import type { IncomeLedgerRow } from './IncomeLedgerEntryList'
import { today } from './viewUtils'

export function currentMonth() {
  return today().slice(0, 7)
}

export function matchesLedgerDate(date: string, month: string, startDate: string, endDate: string) {
  const normalizedDate = date.trim()
  return (
    (!month || normalizedDate.startsWith(month)) &&
    (!startDate || normalizedDate >= startDate) &&
    (!endDate || normalizedDate <= endDate)
  )
}

export function matchesLedgerText(value: string, query: string) {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true
  return normalizeSearchText(value).includes(normalizedQuery)
}

export function matchesLedgerQuery(values: Array<string | undefined>, query: string) {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true
  return values.some((value) => normalizeSearchText(value ?? '').includes(normalizedQuery))
}

function normalizeSearchText(value: string) {
  return value.trim().toLocaleLowerCase('ko-KR')
}

export function sortIncomeLedgerRows(
  dues: LedgerEntry[],
  incomes: IncomeEntry[],
  participants: Participant[],
  balanceSnapshots: ReturnType<typeof buildLedgerBalanceSnapshots>,
): IncomeLedgerRow[] {
  const nicknameById = new Map(participants.map((participant) => [participant.id, participant.nickname]))
  const rows: IncomeLedgerRow[] = [
    ...dues.map((entry, order) => ({
      type: 'due' as const,
      entry,
      order,
      balanceAfter: balanceSnapshots.dues.get(entry.id) ?? 0,
    })),
    ...incomes.map((entry, order) => ({
      type: 'income' as const,
      entry,
      order: order + dues.length,
      balanceAfter: balanceSnapshots.incomes.get(entry.id) ?? 0,
    })),
  ]

  return rows.sort((left, right) => {
    const dateOrder = right.entry.date.localeCompare(left.entry.date)
    if (dateOrder !== 0) return dateOrder
    const amountOrder = right.entry.amount - left.entry.amount
    if (amountOrder !== 0) return amountOrder
    const typeOrder = (left.type === 'due' ? 0 : 1) - (right.type === 'due' ? 0 : 1)
    if (typeOrder !== 0) return typeOrder
    const leftLabel = left.type === 'due' ? nicknameById.get(left.entry.participantId) ?? '' : left.entry.memo
    const rightLabel = right.type === 'due' ? nicknameById.get(right.entry.participantId) ?? '' : right.entry.memo
    return leftLabel.localeCompare(rightLabel, 'ko-KR', { numeric: true, sensitivity: 'base' }) || left.order - right.order
  })
}
