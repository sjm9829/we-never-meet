import { describe, expect, it } from 'vitest'
import {
  buildLedgerBalanceSnapshots,
  buildMemberDueSummaries,
  buildMemberMonthlyDueMatrix,
  normalizeExpenseSplitParticipantIds,
  resolveExpenseSplitParticipantIds,
  sortDueEntries,
  sortExpenseEntries,
  sortIncomeEntries,
  sortLedgerMeetupRecords,
  summarizeExpenseSplit,
} from './lib/ledgerUtils'
import type { ExpenseEntry, IncomeEntry, LedgerEntry, MeetupRecord, Participant } from './groupTypes'

const participants: Participant[] = [
  { id: 'owner', nickname: '정민쓰', color: '#a9c7e8' },
  { id: 'mangki', nickname: '망키', color: '#80cbc4' },
  { id: 'wang', nickname: '왕고추', color: '#e94b4b' },
]

describe('ledger sorting', () => {
  it('sorts dues by date descending, then amount descending, then nickname ascending', () => {
    const dues: LedgerEntry[] = [
      { id: '1', participantId: 'wang', amount: 10000, date: '2026-05-01', memo: '회비' },
      { id: '2', participantId: 'mangki', amount: 10000, date: '2025-12-01', memo: '회비' },
      { id: '3', participantId: 'owner', amount: 10000, date: '2025-12-01', memo: '회비' },
      { id: '4', participantId: 'wang', amount: 30000, date: '2025-12-01', memo: '선납' },
    ]

    expect(sortDueEntries(dues, participants).map((entry) => entry.id)).toEqual(['1', '4', '2', '3'])
  })

  it('sorts expenses by date descending, then amount ascending, then payer ascending', () => {
    const expenses: ExpenseEntry[] = [
      { id: '1', payerName: '정민쓰', amount: 20000, date: '2026-05-02', category: '식비', memo: '밥' },
      { id: '2', payerName: '왕고추', amount: 10000, date: '2026-05-03', category: '간식', memo: '커피' },
      { id: '3', payerName: '망키', amount: 10000, date: '2026-05-03', category: '간식', memo: '빵' },
      { id: '4', payerName: '정민쓰', amount: 5000, date: '2026-05-03', category: '간식', memo: '과자' },
    ]

    expect(sortExpenseEntries(expenses).map((entry) => entry.id)).toEqual(['4', '3', '2', '1'])
  })

  it('sorts payerless income by date descending and amount descending', () => {
    const incomes: IncomeEntry[] = [
      { id: '1', amount: 150, date: '2026-05-01', memo: '통장 이자' },
      { id: '2', amount: 300, date: '2026-06-01', memo: '환급금' },
      { id: '3', amount: 100, date: '2026-06-01', memo: '기타 수입' },
      { id: '4', amount: 500, date: '2026-06-01', memo: '지원금' },
    ]

    expect(sortIncomeEntries(incomes).map((entry) => entry.id)).toEqual(['4', '2', '3', '1'])
  })

  it('sorts meetup records by date descending and title ascending', () => {
    const meetups: MeetupRecord[] = [
      { id: '1', title: '저녁', date: '2026-05-03', place: '', memo: '' },
      { id: '2', title: '아침', date: '2026-05-03', place: '', memo: '' },
      { id: '3', title: '점심', date: '2026-05-02', place: '', memo: '' },
    ]

    expect(sortLedgerMeetupRecords(meetups).map((entry) => entry.id)).toEqual(['2', '1', '3'])
  })
})

describe('member due summaries', () => {
  it('uses explicit member total targets instead of monthly targets', () => {
    const dues: LedgerEntry[] = [
      { id: '1', participantId: 'owner', amount: 10000, date: '2026-05-01', memo: '회비' },
      { id: '2', participantId: 'owner', amount: 10000, date: '2026-06-01', memo: '회비' },
      { id: '3', participantId: 'mangki', amount: 10000, date: '2026-05-01', memo: '회비' },
      { id: '4', participantId: 'wang', amount: 30000, date: '2026-05-01', memo: '선납' },
    ]

    const summaries = buildMemberDueSummaries(participants, dues, [
      { participantId: 'owner', monthlyAmount: 30000 },
      { participantId: 'mangki', monthlyAmount: 30000 },
      { participantId: 'wang', monthlyAmount: 30000 },
    ])

    expect(summaries.map((summary) => [summary.participant.id, summary.unpaidAmount])).toEqual([
      ['owner', 10000],
      ['mangki', 20000],
      ['wang', 0],
    ])
  })

  it('uses the owner paid amount as the default target for members without explicit targets', () => {
    const dues: LedgerEntry[] = [
      { id: '1', participantId: 'owner', amount: 20000, date: '2026-05-01', memo: '회비' },
      { id: '2', participantId: 'mangki', amount: 10000, date: '2026-05-01', memo: '회비' },
      { id: '3', participantId: 'wang', amount: 10000, date: '2026-05-01', memo: '회비' },
    ]

    const summaries = buildMemberDueSummaries(
      participants,
      dues,
      [
        { participantId: 'owner', monthlyAmount: 30000 },
        { participantId: 'wang', monthlyAmount: 10000 },
      ],
      'owner',
    )

    const owner = summaries.find((summary) => summary.participant.id === 'owner')
    const mangki = summaries.find((summary) => summary.participant.id === 'mangki')
    const wang = summaries.find((summary) => summary.participant.id === 'wang')

    expect(owner?.targetAmount).toBe(30000)
    expect(owner?.explicitTargetAmount).toBe(30000)
    expect(owner?.unpaidAmount).toBe(10000)
    expect(mangki?.targetAmount).toBe(20000)
    expect(mangki?.explicitTargetAmount).toBeUndefined()
    expect(mangki?.unpaidAmount).toBe(10000)
    expect(wang?.targetAmount).toBe(10000)
    expect(wang?.explicitTargetAmount).toBe(10000)
    expect(wang?.unpaidAmount).toBe(0)
  })

  it('ignores zero targets and falls back to the owner paid amount', () => {
    const dues: LedgerEntry[] = [
      { id: '1', participantId: 'owner', amount: 440000, date: '2026-05-01', memo: '회비' },
      { id: '2', participantId: 'mangki', amount: 310000, date: '2026-05-01', memo: '회비' },
    ]

    const summaries = buildMemberDueSummaries(
      participants,
      dues,
      [
        { participantId: 'owner', monthlyAmount: 0 },
        { participantId: 'mangki', monthlyAmount: 0 },
      ],
      'owner',
    )

    const owner = summaries.find((summary) => summary.participant.id === 'owner')
    const mangki = summaries.find((summary) => summary.participant.id === 'mangki')

    expect(owner?.targetAmount).toBe(440000)
    expect(owner?.explicitTargetAmount).toBeUndefined()
    expect(owner?.unpaidAmount).toBe(0)
    expect(mangki?.targetAmount).toBe(440000)
    expect(mangki?.explicitTargetAmount).toBeUndefined()
    expect(mangki?.unpaidAmount).toBe(130000)
  })

  it('uses the owner paid amount as the default target when the owner target is not explicit', () => {
    const dues: LedgerEntry[] = [
      { id: '1', participantId: 'owner', amount: 50000, date: '2026-05-01', memo: '추가 납입' },
      { id: '2', participantId: 'mangki', amount: 10000, date: '2026-05-01', memo: '회비' },
      { id: '3', participantId: 'wang', amount: 10000, date: '2026-05-01', memo: '회비' },
      { id: '4', participantId: 'owner', amount: 10000, date: '2026-06-01', memo: '회비' },
      { id: '5', participantId: 'mangki', amount: 10000, date: '2026-06-01', memo: '회비' },
    ]

    const summaries = buildMemberDueSummaries(participants, dues, [], 'owner')
    const wang = summaries.find((summary) => summary.participant.id === 'wang')

    expect(wang?.targetAmount).toBe(60000)
    expect(wang?.unpaidAmount).toBe(50000)
  })
})

describe('ledger balance snapshots', () => {
  it('calculates the balance after each income and expense transaction with same-date amount ordering', () => {
    const dues: LedgerEntry[] = [
      { id: 'due-newer', participantId: 'mangki', amount: 10000, date: '2026-06-02', memo: '회비' },
      { id: 'due-older', participantId: 'owner', amount: 20000, date: '2026-06-01', memo: '회비' },
      { id: 'due-large', participantId: 'wang', amount: 30000, date: '2026-06-02', memo: '선납' },
    ]
    const incomes: IncomeEntry[] = [{ id: 'interest', amount: 300, date: '2026-06-02', memo: '통장 이자' }]
    const expenses: ExpenseEntry[] = [
      { id: 'snack', payerName: '정민쓰', amount: 5000, date: '2026-06-02', category: '간식', memo: '커피' },
      { id: 'taxi', payerName: '왕고추', amount: 3000, date: '2026-06-02', category: '교통', memo: '택시' },
      { id: 'meal', payerName: '망키', amount: 12000, date: '2026-06-03', category: '식비', memo: '저녁' },
    ]

    const snapshots = buildLedgerBalanceSnapshots(dues, incomes, expenses)

    expect(snapshots.dues.get('due-older')).toBe(20000)
    expect(snapshots.dues.get('due-large')).toBe(50000)
    expect(snapshots.dues.get('due-newer')).toBe(60000)
    expect(snapshots.incomes.get('interest')).toBe(60300)
    expect(snapshots.expenses.get('taxi')).toBe(57300)
    expect(snapshots.expenses.get('snack')).toBe(52300)
    expect(snapshots.expenses.get('meal')).toBe(40300)
  })
})

describe('member monthly due matrix', () => {
  it('builds monthly rows and yearly total rows for participant dues', () => {
    const dues: LedgerEntry[] = [
      { id: '1', participantId: 'owner', amount: 10000, date: '2025-11-01', memo: '회비' },
      { id: '2', participantId: 'mangki', amount: 20000, date: '2025-11-10', memo: '추가' },
      { id: '3', participantId: 'owner', amount: 10000, date: '2026-01-01', memo: '회비' },
      { id: '4', participantId: 'removed', amount: 99999, date: '2026-01-01', memo: '제외' },
    ]

    const matrix = buildMemberMonthlyDueMatrix(participants, dues)

    expect(matrix.rows.map((row) => row.label)).toEqual(['2025-11', '2025-12', '2025 합계', '2026-01', '2026 합계'])
    expect(matrix.rows[0].amounts.owner).toBe(10000)
    expect(matrix.rows[1].amounts.owner).toBe(0)
    expect(matrix.rows[2].amounts.mangki).toBe(20000)
    expect(matrix.rows[4].amounts.owner).toBe(10000)
    expect(matrix.totals.owner).toBe(20000)
    expect(matrix.totals.mangki).toBe(20000)
    expect(matrix.grandTotal).toBe(40000)
  })
})

describe('expense split participant ids', () => {
  const activeParticipants: Participant[] = [
    { id: 'a', nickname: 'A', color: '#111111' },
    { id: 'b', nickname: 'B', color: '#222222' },
    { id: 'c', nickname: 'C', color: '#333333' },
  ]

  it('falls back to all active participants when splitParticipantIds is missing', () => {
    const result = resolveExpenseSplitParticipantIds({ splitParticipantIds: undefined }, activeParticipants)
    expect(result).toEqual(['a', 'b', 'c'])
  })

  it('falls back to all active participants when splitParticipantIds is empty', () => {
    const result = resolveExpenseSplitParticipantIds({ splitParticipantIds: [] }, activeParticipants)
    expect(result).toEqual(['a', 'b', 'c'])
  })

  it('returns the configured subset while filtering out inactive ids and duplicates', () => {
    const result = resolveExpenseSplitParticipantIds(
      { splitParticipantIds: ['a', 'a', 'gone', 'c'] },
      activeParticipants,
    )
    expect(result).toEqual(['a', 'c'])
  })

  it('summarizes the split with a label and the names of selected participants', () => {
    const summary = summarizeExpenseSplit({ splitParticipantIds: ['a', 'b'] }, activeParticipants)
    expect(summary.label).toBe('정산 2명')
    expect(summary.names).toEqual(['A', 'B'])
  })

  it('summarizes the full active roster as 정산 전원', () => {
    const summary = summarizeExpenseSplit({ splitParticipantIds: undefined }, activeParticipants)
    expect(summary.label).toBe('정산 전원')
    expect(summary.names).toEqual(['A', 'B', 'C'])
  })

  it('normalizes a proper subset of selected ids and returns undefined when everyone or no one is selected', () => {
    expect(normalizeExpenseSplitParticipantIds(['a', 'b'], activeParticipants)).toEqual(['a', 'b'])
    expect(normalizeExpenseSplitParticipantIds(['a', 'b', 'c'], activeParticipants)).toBeUndefined()
    expect(normalizeExpenseSplitParticipantIds([], activeParticipants)).toBeUndefined()
    expect(normalizeExpenseSplitParticipantIds(['gone', 'a'], activeParticipants)).toEqual(['a'])
    expect(normalizeExpenseSplitParticipantIds(['a', 'a', 'b'], activeParticipants)).toEqual(['a', 'b'])
  })
})
