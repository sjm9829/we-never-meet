import {
  BanknoteArrowDown,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  PiggyBank,
  Pencil,
  ReceiptText,
  Settings,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { meetupLabel } from '../calendarUtils'
import type { ExpenseEntry, GroupState, IncomeEntry, LedgerEntry, LedgerTab, MeetupRecord, Participant } from '../groupTypes'
import {
  buildLedgerBalanceSnapshots,
  buildMemberDueSummaries,
  buildMemberMonthlyDueMatrix,
  sortDueEntries,
  sortExpenseEntries,
  sortIncomeEntries,
  sortLedgerMeetupRecords,
  summarizeExpenseSplit,
} from '../ledgerUtils'
import { MeetupEntryList, Metric } from './viewShared'
import { participantLabel, sortMeetupsByRecentDate, today, useMobileLayout } from './viewUtils'

type DueToolPanel = 'bulk' | 'income' | 'filters' | null

type IncomeLedgerRow =
  | { type: 'due'; entry: LedgerEntry; order: number; balanceAfter: number }
  | { type: 'income'; entry: IncomeEntry; order: number; balanceAfter: number }

type ExpenseLedgerRow = {
  entry: ExpenseEntry
  balanceAfter: number
}

type DueLedgerFilters = {
  participantId: string
  month: string
  startDate: string
  endDate: string
  query: string
}

type ExpenseLedgerFilters = {
  payerName: string
  category: string
  meetupId: string
  month: string
  startDate: string
  endDate: string
  query: string
}

type LedgerTabDefinition = {
  id: LedgerTab
  label: string
  icon: ReactNode
}

const LEDGER_TABS: LedgerTabDefinition[] = [
  {
    id: 'dues',
    label: '납부내역',
    icon: <PiggyBank size={16} />,
  },
  {
    id: 'expenses',
    label: '사용내역',
    icon: <ReceiptText size={16} />,
  },
  {
    id: 'records',
    label: '모임기록',
    icon: <ClipboardList size={16} />,
  },
]

const krw = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
})

function currentMonth() {
  return today().slice(0, 7)
}

function dueTargetFieldName(participantId: string) {
  return `dueTarget:${participantId}`
}

function matchesLedgerDate(date: string, month: string, startDate: string, endDate: string) {
  const normalizedDate = date.trim()
  return (
    (!month || normalizedDate.startsWith(month)) &&
    (!startDate || normalizedDate >= startDate) &&
    (!endDate || normalizedDate <= endDate)
  )
}

function matchesLedgerText(value: string, query: string) {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true
  return normalizeSearchText(value).includes(normalizedQuery)
}

function matchesLedgerQuery(values: Array<string | undefined>, query: string) {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true
  return values.some((value) => normalizeSearchText(value ?? '').includes(normalizedQuery))
}

function normalizeSearchText(value: string) {
  return value.trim().toLocaleLowerCase('ko-KR')
}

function sortIncomeLedgerRows(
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

function LedgerView({
  group,
  activeParticipants,
  activeTab,
  balance,
  duesTotal,
  incomeTotal,
  ledgerIncomeTotal,
  expenseTotal,
  canManageLedger,
  onAddDue,
  onAddBulkDues,
  onAddIncome,
  onAddExpense,
  onCreateMeetup,
  onChangeTab,
  onDeleteDue,
  onDeleteIncome,
  onDeleteExpense,
  onDeleteMeetup,
  onUpdateDue,
  onUpdateIncome,
  onUpdateExpense,
  onUpdateMeetup,
  onUpdateDueTargets,
}: {
  group: GroupState
  activeParticipants: Participant[]
  activeTab: LedgerTab
  balance: number
  duesTotal: number
  incomeTotal: number
  ledgerIncomeTotal: number
  expenseTotal: number
  canManageLedger: boolean
  onAddDue: (event: FormEvent<HTMLFormElement>) => void
  onAddBulkDues: (event: FormEvent<HTMLFormElement>) => void
  onAddIncome: (event: FormEvent<HTMLFormElement>) => void
  onAddExpense: (event: FormEvent<HTMLFormElement>) => void
  onCreateMeetup: (event: FormEvent<HTMLFormElement>) => void
  onChangeTab: (tab: LedgerTab) => void
  onDeleteDue: (id: string) => void
  onDeleteIncome: (id: string) => void
  onDeleteExpense: (id: string) => void
  onDeleteMeetup: (id: string) => void
  onUpdateDue: (id: string, entry: { participantId: string; amount: number; date: string; memo: string }) => void
  onUpdateIncome: (id: string, entry: { amount: number; date: string; memo: string }) => void
  onUpdateExpense: (
    id: string,
    entry: {
      payerName: string
      amount: number
      date: string
      category: string
      memo: string
      meetupId?: string
      splitParticipantIds?: string[]
    },
  ) => void
  onUpdateMeetup: (id: string, entry: { title: string; date: string; place: string; memo: string }) => void
  onUpdateDueTargets: (event: FormEvent<HTMLFormElement>) => void
}) {
  const [dueToolPanel, setDueToolPanel] = useState<DueToolPanel>(null)
  const [isDueDetailOpen, setIsDueDetailOpen] = useState(false)
  const [isDueTargetDialogOpen, setIsDueTargetDialogOpen] = useState(false)
  const isMobileLayout = useMobileLayout()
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

  return (
    <div className="screen-stack">
      <div className="ledger-role-pill-row">
        <span
          className={`ledger-role-pill${canManageLedger ? '' : ' readonly'}`}
          role="status"
          aria-label={canManageLedger ? '총무 모드' : '읽기 전용'}
        >
          {canManageLedger ? '총무 모드' : '읽기 전용'}
        </span>
        {canManageLedger ? (
          <span className="ledger-role-pill-hint">납부 / 사용 / 회비장 편집 가능</span>
        ) : (
          <span className="ledger-role-pill-hint">조회만 가능합니다</span>
        )}
      </div>
      <section className="metric-grid">
        <Metric
          icon={<PiggyBank size={19} />}
          label="수입 합계"
          value={krw.format(ledgerIncomeTotal)}
          caption={incomeTotal > 0 ? `납부 ${krw.format(duesTotal)} + 기타 ${krw.format(incomeTotal)}` : '납부 입력'}
        />
        <Metric icon={<ReceiptText size={19} />} label="사용 합계" value={krw.format(expenseTotal)} caption="총무 입력" />
        <Metric
          icon={<BanknoteArrowDown size={19} />}
          label="잔액"
          value={krw.format(balance)}
          caption={balance >= 0 ? '수입 - 사용' : '사용이 수입보다 많음'}
          tone="primary"
        />
      </section>
      <section className="mobile-ledger-summary" aria-label="회비 요약">
        <strong>{krw.format(balance)}</strong>
        <span>수입 {krw.format(ledgerIncomeTotal)} · 사용 {krw.format(expenseTotal)}</span>
      </section>
      <section className="member-dues-summary" aria-label="멤버별 납부 현황">
        <div className="member-dues-summary-header">
          <div className="member-dues-summary-title">
            <strong>멤버별 납부 현황</strong>
            <span>{isMobileLayout ? '납부표에서 전체 확인' : '납부금 / 기준 대비 미납금'}</span>
          </div>
          <div className="member-dues-summary-actions">
            <button type="button" className="member-dues-header-action" onClick={() => setIsDueDetailOpen(true)}>
              <ReceiptText size={14} />
              납부표 보기
            </button>
            {canManageLedger && (
              <button type="button" className="member-dues-header-action target" onClick={() => setIsDueTargetDialogOpen(true)}>
                <Settings size={14} />
                목표액 설정
              </button>
            )}
          </div>
        </div>
        {!isMobileLayout && (
          <div className="member-dues-summary-list">
            {memberDueSummaries.map((summary) => (
              <article key={summary.participant.id} className={summary.unpaidAmount > 0 ? 'has-unpaid' : undefined}>
                <div className="member-dues-summary-name">
                  <i style={{ background: summary.participant.color }} aria-hidden="true" />
                  <strong title={summary.participant.nickname}>{summary.participant.nickname}</strong>
                </div>
                <dl className={summary.unpaidAmount > 0 ? undefined : 'only-paid'}>
                  <div>
                    <dt>납부</dt>
                    <dd>{krw.format(summary.paidAmount)}</dd>
                  </div>
                  {summary.unpaidAmount > 0 && (
                    <div className="member-dues-summary-unpaid">
                      <dt>미납</dt>
                      <dd>{krw.format(summary.unpaidAmount)}</dd>
                    </div>
                  )}
                </dl>
                {summary.explicitTargetAmount !== undefined && <small>총 목표 {krw.format(summary.explicitTargetAmount)}</small>}
              </article>
            ))}
          </div>
        )}
      </section>
      {isDueDetailOpen && (
        <MemberDueDetailDialog
          participants={activeParticipants}
          matrix={memberMonthlyDueMatrix}
          onClose={() => setIsDueDetailOpen(false)}
        />
      )}
      {canManageLedger && isDueTargetDialogOpen && (
        <DueTargetDialog
          summaries={memberDueSummaries}
          onSubmit={onUpdateDueTargets}
          onClose={() => setIsDueTargetDialogOpen(false)}
        />
      )}

      <section className="panel">
        <div className="tabs ledger-tabs" role="tablist" aria-label="회비장 탭">
          {LEDGER_TABS.map((tab) => (
            <TabButton
              key={tab.id}
              active={activeTab === tab.id}
              label={tab.label}
              icon={tab.icon}
              onClick={() => onChangeTab(tab.id)}
            />
          ))}
        </div>

        {activeTab === 'dues' && (
          <div className="tab-body">
            {canManageLedger && (
              <details className="ledger-entry-collapsible due-entry-collapsible dues-entry-panel" open={isMobileLayout ? undefined : true}>
                <summary>
                  <CheckCircle2 size={15} />
                  납부 추가
                </summary>
                <form className="ledger-form dues" onSubmit={onAddDue}>
                  <label className="ledger-mobile-field">
                    <span>멤버</span>
                    <select name="participantId" defaultValue="">
                      <option value="" disabled>
                        멤버
                      </option>
                      {activeParticipants.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.nickname}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ledger-mobile-field">
                    <span>금액</span>
                    <input name="amount" type="number" min="0" step="1" placeholder="금액" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>날짜</span>
                    <input name="date" type="date" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>메모</span>
                    <input name="memo" placeholder="메모" />
                  </label>
                  <div className="ledger-form-actions">
                    <label className="continuous-entry-toggle">
                      <input name="keepContinuous" type="checkbox" />
                      연속입력
                    </label>
                    <button type="submit" className="primary-action">
                      <CheckCircle2 size={16} />
                      납부 추가
                    </button>
                  </div>
                </form>
              </details>
            )}
            <div className={`ledger-compact-tools${canManageLedger ? '' : ' filter-only'}`} aria-label="납부내역 보조 기능">
              {canManageLedger && (
                <>
                  <button
                    type="button"
                    className={`tool-chip${dueToolPanel === 'bulk' ? ' active' : ''}`}
                    aria-expanded={dueToolPanel === 'bulk'}
                    aria-controls="bulk-due-panel"
                    onClick={() => setDueToolPanel((panel) => (panel === 'bulk' ? null : 'bulk'))}
                  >
                    <ClipboardList size={15} />
                    일괄 등록
                  </button>
                  <button
                    type="button"
                    className={`tool-chip${dueToolPanel === 'income' ? ' active' : ''}`}
                    aria-expanded={dueToolPanel === 'income'}
                    aria-controls="ledger-income-panel"
                    onClick={() => setDueToolPanel((panel) => (panel === 'income' ? null : 'income'))}
                  >
                    <BanknoteArrowDown size={15} />
                    기타 수입
                  </button>
                </>
              )}
              <button
                type="button"
                className={`tool-chip${dueToolPanel === 'filters' ? ' active' : ''}`}
                aria-expanded={dueToolPanel === 'filters'}
                aria-controls="ledger-filter-panel"
                onClick={() => setDueToolPanel((panel) => (panel === 'filters' ? null : 'filters'))}
              >
                <Settings size={15} />
                조회 조건
                <span>
                  {activeDueFilterCount > 0 ? `${activeDueFilterCount}개 적용` : `${filteredIncomeEntryCount} / ${totalIncomeEntryCount}건`}
                </span>
              </button>
            </div>
            {canManageLedger && dueToolPanel === 'bulk' && (
              <section id="bulk-due-panel" className="ledger-tool-panel bulk-due-panel" aria-label="일괄 등록">
                  <form className="bulk-due-form" onSubmit={onAddBulkDues}>
                    <fieldset className="bulk-member-picker">
                      <div className="bulk-member-picker-header">
                        <legend>멤버 선택</legend>
                        <span>{activeParticipants.length}명</span>
                      </div>
                      <div className="bulk-member-grid">
                        {activeParticipants.map((member) => (
                          <label key={member.id} className="checkbox-control" title={member.nickname}>
                            <input name="participantIds" type="checkbox" value={member.id} defaultChecked />
                            <span>{member.nickname}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div className="bulk-due-controls">
                      <label>
                        시작 월
                        <input name="startMonth" type="month" defaultValue={currentMonth()} />
                      </label>
                      <label>
                        종료 월
                        <input name="endMonth" type="month" defaultValue={currentMonth()} />
                      </label>
                      <label>
                        금액
                        <input name="amount" type="number" min="0" step="1" placeholder="금액" />
                      </label>
                      <label className="bulk-due-memo">
                        메모
                        <input name="memo" placeholder="회비" />
                      </label>
                      <button type="submit" className="primary-action">
                        <CheckCircle2 size={16} />
                        일괄 추가
                      </button>
                    </div>
                  </form>
              </section>
            )}
            {canManageLedger && dueToolPanel === 'income' && (
              <section id="ledger-income-panel" className="ledger-tool-panel ledger-income-panel" aria-label="기타 수입">
                <div className="ledger-tool-panel-header">
                  <b>기타 수입</b>
                  <span>납부자 없음</span>
                </div>
                  <form className="ledger-form income" onSubmit={onAddIncome}>
                    <label className="ledger-mobile-field">
                      <span>날짜</span>
                      <input name="date" type="date" />
                    </label>
                    <label className="ledger-mobile-field">
                      <span>금액</span>
                      <input name="amount" type="number" min="0" step="1" placeholder="금액" />
                    </label>
                    <label className="ledger-mobile-field">
                      <span>메모</span>
                      <input name="memo" placeholder="이자, 환급금" />
                    </label>
                    <button type="submit" className="primary-action">
                      <CheckCircle2 size={16} />
                      수입 추가
                    </button>
                  </form>
              </section>
            )}
            {dueToolPanel === 'filters' && (
              <section id="ledger-filter-panel" className="ledger-tool-panel ledger-filter-panel" aria-label="조회 조건">
                <div className="ledger-tool-panel-header">
                  <b>조회 조건</b>
                  <span>{filteredIncomeEntryCount} / {totalIncomeEntryCount}건</span>
                </div>
              <div className="ledger-filter-form">
                <label>
                  인원
                  <select
                    value={dueFilters.participantId}
                    onChange={(event) => {
                      const participantId = event.currentTarget.value
                      setDueFilters((filters) => ({ ...filters, participantId }))
                    }}
                  >
                    <option value="">전체</option>
                    {group.participants.map((member) => (
                      <option key={member.id} value={member.id}>
                        {participantLabel(member)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  월
                  <input
                    type="month"
                    value={dueFilters.month}
                    onChange={(event) => {
                      const month = event.currentTarget.value
                      setDueFilters((filters) => ({ ...filters, month }))
                    }}
                  />
                </label>
                <label>
                  시작일
                  <input
                    type="date"
                    value={dueFilters.startDate}
                    onChange={(event) => {
                      const startDate = event.currentTarget.value
                      setDueFilters((filters) => ({ ...filters, startDate }))
                    }}
                  />
                </label>
                <label>
                  종료일
                  <input
                    type="date"
                    value={dueFilters.endDate}
                    onChange={(event) => {
                      const endDate = event.currentTarget.value
                      setDueFilters((filters) => ({ ...filters, endDate }))
                    }}
                  />
                </label>
                <label className="ledger-filter-search-field">
                  검색
                  <input
                    value={dueFilters.query}
                    onChange={(event) => {
                      const query = event.currentTarget.value
                      setDueFilters((filters) => ({ ...filters, query }))
                    }}
                    placeholder="메모, 금액, 날짜"
                  />
                </label>
                <button type="button" className="secondary-action" onClick={resetDueFilters}>
                  초기화
                </button>
              </div>
            </section>
            )}
            <p className="ledger-result-summary">
              납부내역 {filteredDues.length}건
              {filteredIncomes.length > 0 ? ` · 기타 수입 ${filteredIncomes.length}건` : ''}을 표시 중입니다.
            </p>
            <IncomeLedgerEntryList
              rows={incomeLedgerRows}
              participants={group.participants}
              editable={canManageLedger}
              onDelete={onDeleteDue}
              onDeleteIncome={onDeleteIncome}
              onUpdate={onUpdateDue}
              onUpdateIncome={onUpdateIncome}
            />
          </div>
        )}

        {activeTab === 'expenses' && (
          <div className="tab-body">
            {canManageLedger && (
              <details className="ledger-entry-collapsible expense-entry-collapsible" open={isMobileLayout ? undefined : true}>
                <summary>
                  <ReceiptText size={15} />
                  사용 추가
                </summary>
                <form className="ledger-form expense" onSubmit={onAddExpense}>
                  <label className="ledger-mobile-field">
                    <span>날짜</span>
                    <input name="date" type="date" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>금액</span>
                    <input name="amount" type="number" min="0" step="1" placeholder="금액" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>분류</span>
                    <input name="category" placeholder="분류" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>결제자</span>
                    <input name="payerName" placeholder="결제자" />
                  </label>
                  <label className="ledger-mobile-field ledger-field-wide">
                    <span>연결 모임</span>
                    <select name="meetupId" defaultValue="" aria-label="연결할 모임">
                      <option value="">모임 선택 안함</option>
                      {recentMeetups.map((meetup) => (
                        <option key={meetup.id} value={meetup.id}>
                          {meetupLabel(meetup)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ledger-mobile-field ledger-field-wide">
                    <span>메모</span>
                    <input name="memo" placeholder="메모" />
                  </label>
                  <fieldset className="expense-split-picker" aria-label="정산 대상">
                    <legend>정산 대상</legend>
                    {activeParticipants.length === 0 ? (
                      <p className="expense-split-empty">정산할 멤버가 없습니다.</p>
                    ) : (
                      <div className="expense-split-grid">
                        {activeParticipants.map((member) => (
                          <label key={member.id} className="checkbox-control" title={member.nickname}>
                            <input name="splitParticipantIds" type="checkbox" value={member.id} defaultChecked />
                            <span>{member.nickname}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </fieldset>
                  <div className="ledger-form-actions">
                    <label className="continuous-entry-toggle">
                      <input name="keepContinuous" type="checkbox" />
                      연속입력
                    </label>
                    <button type="submit" className="primary-action">
                      <CheckCircle2 size={16} />
                      사용 추가
                    </button>
                  </div>
                </form>
              </details>
            )}
            <div className="ledger-tools-row ledger-tools-row-single">
              <details className="ledger-filter-panel">
              <summary>
                조회 조건
                <span>{filteredExpenses.length} / {group.expenses.length}건</span>
              </summary>
              <div className="ledger-filter-form expense">
                <label>
                  결제자
                  <input
                    value={expenseFilters.payerName}
                    onChange={(event) => {
                      const payerName = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, payerName }))
                    }}
                    placeholder="이름"
                  />
                </label>
                <label>
                  분류
                  <input
                    value={expenseFilters.category}
                    onChange={(event) => {
                      const category = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, category }))
                    }}
                    placeholder="식비, 예약금"
                  />
                </label>
                <label>
                  모임
                  <select
                    value={expenseFilters.meetupId}
                    onChange={(event) => {
                      const meetupId = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, meetupId }))
                    }}
                  >
                    <option value="">전체</option>
                    {recentMeetups.map((meetup) => (
                      <option key={meetup.id} value={meetup.id}>
                        {meetupLabel(meetup)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  월
                  <input
                    type="month"
                    value={expenseFilters.month}
                    onChange={(event) => {
                      const month = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, month }))
                    }}
                  />
                </label>
                <label>
                  시작일
                  <input
                    type="date"
                    value={expenseFilters.startDate}
                    onChange={(event) => {
                      const startDate = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, startDate }))
                    }}
                  />
                </label>
                <label>
                  종료일
                  <input
                    type="date"
                    value={expenseFilters.endDate}
                    onChange={(event) => {
                      const endDate = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, endDate }))
                    }}
                  />
                </label>
                <label className="ledger-filter-search-field">
                  검색
                  <input
                    value={expenseFilters.query}
                    onChange={(event) => {
                      const query = event.currentTarget.value
                      setExpenseFilters((filters) => ({ ...filters, query }))
                    }}
                    placeholder="메모, 금액, 날짜"
                  />
                </label>
                <button type="button" className="secondary-action" onClick={resetExpenseFilters}>
                  초기화
                </button>
              </div>
              </details>
            </div>
            <p className="ledger-result-summary">사용내역 {filteredExpenses.length}건을 표시 중입니다.</p>
            <ExpenseEntryList
              rows={expenseLedgerRows}
              meetups={group.meetups}
              activeParticipants={activeParticipants}
              editable={canManageLedger}
              onDelete={onDeleteExpense}
              onUpdate={onUpdateExpense}
            />
          </div>
        )}

        {activeTab === 'records' && (
          <div className="tab-body">
            {canManageLedger && (
              <details className="ledger-entry-collapsible record-entry-collapsible" open={isMobileLayout ? undefined : true}>
                <summary>
                  <CalendarPlus size={15} />
                  기록 추가
                </summary>
                <form className="record-form ledger-record-form" onSubmit={onCreateMeetup}>
                  <label className="ledger-mobile-field">
                    <span>모임 이름</span>
                    <input name="title" placeholder="모임 이름" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>날짜</span>
                    <input name="date" type="date" aria-label="모임 날짜" />
                  </label>
                  <label className="ledger-mobile-field">
                    <span>장소</span>
                    <input name="place" placeholder="장소" />
                  </label>
                  <label className="ledger-mobile-field ledger-field-wide">
                    <span>메모</span>
                    <input name="memo" placeholder="메모" />
                  </label>
                  <button type="submit" className="primary-action">
                    <CalendarPlus size={16} />
                    기록 추가
                  </button>
                </form>
              </details>
            )}
            <MeetupEntryList entries={ledgerMeetups} editable={canManageLedger} onDelete={onDeleteMeetup} onUpdate={onUpdateMeetup} />
          </div>
        )}
      </section>
    </div>
  )
}

function MemberDueDetailDialog({
  participants,
  matrix,
  onClose,
}: {
  participants: Participant[]
  matrix: ReturnType<typeof buildMemberMonthlyDueMatrix>
  onClose: () => void
}) {
  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="member-due-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="member-due-detail-title">
        <div className="member-due-detail-header">
          <div>
            <span>월별 납부 상세</span>
            <h3 id="member-due-detail-title">멤버별 납부 현황</h3>
          </div>
          <button type="button" className="secondary-action icon-action" aria-label="월별 납부 상세 닫기" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <div className="member-due-table-scroll">
          {matrix.rows.length > 0 ? (
            <table className="member-due-table">
              <thead>
                <tr>
                  <th scope="col">월</th>
                  {participants.map((participant) => (
                    <th key={participant.id} scope="col">
                      {participant.nickname}
                    </th>
                  ))}
                  <th scope="col">합계</th>
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row) => (
                  <tr key={`${row.kind}-${row.label}`} className={row.kind === 'yearTotal' ? 'is-year-total' : undefined}>
                    <th scope="row">{row.label}</th>
                    {participants.map((participant) => {
                      const amount = row.amounts[participant.id] ?? 0
                      return (
                        <td key={participant.id}>{amount > 0 ? krw.format(amount) : '-'}</td>
                      )
                    })}
                    <td>{row.totalAmount > 0 ? krw.format(row.totalAmount) : '-'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">전체 합계</th>
                  {participants.map((participant) => (
                    <td key={participant.id}>
                      {(matrix.totals[participant.id] ?? 0) > 0 ? krw.format(matrix.totals[participant.id] ?? 0) : '-'}
                    </td>
                  ))}
                  <td>{matrix.grandTotal > 0 ? krw.format(matrix.grandTotal) : '-'}</td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <p className="member-due-empty">아직 납부내역이 없습니다.</p>
          )}
        </div>
      </section>
    </div>
  )
}

function DueTargetDialog({
  summaries,
  onSubmit,
  onClose,
}: {
  summaries: ReturnType<typeof buildMemberDueSummaries>
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  function submitTargets(event: FormEvent<HTMLFormElement>) {
    onSubmit(event)
    onClose()
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="due-target-dialog" role="dialog" aria-modal="true" aria-labelledby="due-target-dialog-title">
        <div className="member-due-detail-header">
          <div>
            <span>총액 기준</span>
            <h3 id="due-target-dialog-title">개인별 납부 목표액</h3>
          </div>
          <button type="button" className="secondary-action icon-action" aria-label="개인별 납부 목표액 닫기" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <form className="due-target-form due-target-dialog-form" onSubmit={submitTargets}>
          {summaries.map((summary) => (
            <label key={summary.participant.id}>
              <span title={summary.participant.nickname}>{summary.participant.nickname}</span>
              <input
                name={dueTargetFieldName(summary.participant.id)}
                type="number"
                min="0"
                step="1000"
                defaultValue={summary.explicitTargetAmount ?? ''}
                aria-label={`${summary.participant.nickname} 총 납부 목표액`}
              />
            </label>
          ))}
          <div className="due-target-dialog-actions">
            <button type="button" className="secondary-action" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="primary-action">
              <CheckCircle2 size={16} />
              목표액 저장
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

function IncomeLedgerEntryList({
  rows,
  participants,
  editable,
  onDelete,
  onDeleteIncome,
  onUpdate,
  onUpdateIncome,
}: {
  rows: IncomeLedgerRow[]
  participants: Participant[]
  editable: boolean
  onDelete: (id: string) => void
  onDeleteIncome: (id: string) => void
  onUpdate: (id: string, entry: { participantId: string; amount: number; date: string; memo: string }) => void
  onUpdateIncome: (id: string, entry: { amount: number; date: string; memo: string }) => void
}) {
  const [editingId, setEditingId] = useState<{ type: IncomeLedgerRow['type']; id: string } | null>(null)
  const isMobileLayout = useMobileLayout()
  const baseVisibleCount = isMobileLayout ? 5 : 8
  const rowIdentity = rows.map((row) => `${row.type}:${row.entry.id}`).join('|')
  const [listView, setListView] = useState({ rowIdentity, baseVisibleCount, visibleCount: baseVisibleCount })
  const visibleCount =
    listView.rowIdentity === rowIdentity && listView.baseVisibleCount === baseVisibleCount
      ? listView.visibleCount
      : baseVisibleCount
  const visibleRows = rows.slice(0, visibleCount)
  const hiddenCount = Math.max(rows.length - visibleRows.length, 0)

  function isEditing(row: IncomeLedgerRow) {
    return editingId?.type === row.type && editingId.id === row.entry.id
  }

  function submitDueEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onUpdate(id, {
      participantId: String(data.get('participantId') ?? ''),
      amount: Number(data.get('amount') ?? 0),
      date: String(data.get('date') ?? '').trim(),
      memo: String(data.get('memo') ?? '').trim(),
    })
    setEditingId(null)
  }

  function submitIncomeEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onUpdateIncome(id, {
      amount: Number(data.get('amount') ?? 0),
      date: String(data.get('date') ?? '').trim(),
      memo: String(data.get('memo') ?? '').trim(),
    })
    setEditingId(null)
  }

  return (
    <div className="entry-list">
      {visibleRows.map((row) => {
        const entry = row.entry

        if (row.type === 'income') {
          return isEditing(row) ? (
            <form
              key={`income-${entry.id}`}
              className="entry-row entry-edit-form income"
              onSubmit={(event) => submitIncomeEdit(event, entry.id)}
            >
              <input name="date" type="date" defaultValue={entry.date} />
              <input name="amount" type="number" min="0" step="1" defaultValue={entry.amount} />
              <input name="memo" placeholder="메모" defaultValue={entry.memo} />
              <div className="entry-edit-actions">
                <button type="submit" className="primary-action">
                  <CheckCircle2 size={15} />
                  저장
                </button>
                <button type="button" className="secondary-action" onClick={() => setEditingId(null)}>
                  <X size={15} />
                  취소
                </button>
              </div>
            </form>
          ) : (
            <article key={`income-${entry.id}`} className="entry-row income-entry-row">
              <div>
                <strong>
                  <span className="entry-type-badge">기타 수입</span>
                  {entry.memo}
                </strong>
                <span>{entry.date} · 기타 수입 · 납부자 없음</span>
              </div>
              <EntryAmount amount={entry.amount} balanceAfter={row.balanceAfter} />
              {editable && (
                <div className="entry-row-actions">
                  <button
                    type="button"
                    className="secondary-action icon-action"
                    aria-label={`${entry.memo} 수정`}
                    onClick={() => setEditingId({ type: row.type, id: entry.id })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button type="button" className="danger-action" aria-label={`${entry.memo} 삭제`} onClick={() => onDeleteIncome(entry.id)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </article>
          )
        }

        const dueEntry = row.entry
        const dueParticipantLabel = participantLabel(participants.find((member) => member.id === dueEntry.participantId))

        return isEditing(row) ? (
          <form key={`due-${dueEntry.id}`} className="entry-row entry-edit-form" onSubmit={(event) => submitDueEdit(event, dueEntry.id)}>
            <select name="participantId" defaultValue={dueEntry.participantId}>
              {participants.map((member) => (
                <option key={member.id} value={member.id}>
                  {participantLabel(member)}
                </option>
              ))}
            </select>
            <input name="amount" type="number" min="0" step="1" defaultValue={dueEntry.amount} />
            <input name="date" type="date" defaultValue={dueEntry.date} />
            <input name="memo" placeholder="메모" defaultValue={dueEntry.memo} />
            <div className="entry-edit-actions">
              <button type="submit" className="primary-action">
                <CheckCircle2 size={15} />
                저장
              </button>
              <button type="button" className="secondary-action" onClick={() => setEditingId(null)}>
                <X size={15} />
                취소
              </button>
            </div>
          </form>
        ) : (
          <article key={`due-${dueEntry.id}`} className="entry-row">
            <div>
              <strong>{dueParticipantLabel}</strong>
              <span>{dueEntry.date} · {dueEntry.memo}</span>
            </div>
            <EntryAmount amount={dueEntry.amount} balanceAfter={row.balanceAfter} />
            {editable && (
              <div className="entry-row-actions">
                <button
                  type="button"
                  className="secondary-action icon-action"
                  aria-label={`${dueParticipantLabel} 수정`}
                  onClick={() => setEditingId({ type: row.type, id: dueEntry.id })}
                >
                  <Pencil size={15} />
                </button>
                <button type="button" className="danger-action" aria-label={`${dueEntry.memo} 삭제`} onClick={() => onDelete(dueEntry.id)}>
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </article>
        )
      })}
      {rows.length > baseVisibleCount && (
        <div className="entry-list-pagination">
          {hiddenCount > 0 ? (
            <button
              type="button"
              className="secondary-action"
              onClick={() =>
                setListView({
                  rowIdentity,
                  baseVisibleCount,
                  visibleCount: Math.min(visibleCount + baseVisibleCount, rows.length),
                })
              }
            >
              {hiddenCount}건 더 보기
            </button>
          ) : (
            <button
              type="button"
              className="secondary-action"
              onClick={() => setListView({ rowIdentity, baseVisibleCount, visibleCount: baseVisibleCount })}
            >
              접기
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function ExpenseEntryList({
  rows,
  meetups,
  activeParticipants,
  editable,
  onDelete,
  onUpdate,
}: {
  rows: ExpenseLedgerRow[]
  meetups: MeetupRecord[]
  activeParticipants: Participant[]
  editable: boolean
  onDelete: (id: string) => void
  onUpdate: (
    id: string,
    entry: {
      payerName: string
      amount: number
      date: string
      category: string
      memo: string
      meetupId?: string
      splitParticipantIds?: string[]
    },
  ) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const isMobileLayout = useMobileLayout()
  const baseVisibleCount = isMobileLayout ? 5 : 8
  const rowIdentity = rows.map((row) => row.entry.id).join('|')
  const [listView, setListView] = useState({ rowIdentity, baseVisibleCount, visibleCount: baseVisibleCount })
  const visibleCount =
    listView.rowIdentity === rowIdentity && listView.baseVisibleCount === baseVisibleCount
      ? listView.visibleCount
      : baseVisibleCount
  const visibleRows = rows.slice(0, visibleCount)
  const hiddenCount = Math.max(rows.length - visibleRows.length, 0)
  const sortedMeetups = useMemo(() => sortMeetupsByRecentDate(meetups), [meetups])

  function submitEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const selectedSplitIds = data
      .getAll('splitParticipantIds')
      .map((value) => String(value))
      .filter(Boolean)
    if (activeParticipants.length > 0 && selectedSplitIds.length === 0) return
    onUpdate(id, {
      payerName: String(data.get('payerName') ?? '').trim(),
      amount: Number(data.get('amount') ?? 0),
      date: String(data.get('date') ?? '').trim(),
      category: String(data.get('category') ?? '').trim(),
      meetupId: String(data.get('meetupId') ?? '').trim(),
      memo: String(data.get('memo') ?? '').trim(),
      splitParticipantIds: selectedSplitIds,
    })
    setEditingId(null)
  }

  return (
    <div className="entry-list">
      {visibleRows.map(({ entry, balanceAfter }) => {
        const splitSummary = summarizeExpenseSplit(entry, activeParticipants)
        return editingId === entry.id ? (
          <form key={entry.id} className="entry-row entry-edit-form expense" onSubmit={(event) => submitEdit(event, entry.id)}>
            <input name="date" type="date" defaultValue={entry.date} />
            <input name="amount" type="number" min="0" step="1" defaultValue={entry.amount} />
            <input name="category" placeholder="분류" defaultValue={entry.category} />
            <input name="payerName" placeholder="결제자" defaultValue={entry.payerName} />
            <select name="meetupId" defaultValue={entry.meetupId ?? ''} aria-label="연결할 모임">
              <option value="">모임 선택 안함</option>
              {sortedMeetups.map((meetup) => (
                <option key={meetup.id} value={meetup.id}>
                  {meetupLabel(meetup)}
                </option>
              ))}
            </select>
            <input name="memo" placeholder="메모" defaultValue={entry.memo} />
            <fieldset className="expense-split-picker" aria-label="정산 대상">
              <legend>정산 대상</legend>
              {activeParticipants.length === 0 ? (
                <p className="expense-split-empty">정산할 멤버가 없습니다.</p>
              ) : (
                <div className="expense-split-grid">
                  {activeParticipants.map((member) => {
                    const defaultSelected = entry.splitParticipantIds
                      ? entry.splitParticipantIds.includes(member.id)
                      : true
                    return (
                      <label key={member.id} className="checkbox-control" title={member.nickname}>
                        <input
                          name="splitParticipantIds"
                          type="checkbox"
                          value={member.id}
                          defaultChecked={defaultSelected}
                        />
                        <span>{member.nickname}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </fieldset>
            <div className="entry-edit-actions">
              <button type="submit" className="primary-action">
                <CheckCircle2 size={15} />
                저장
              </button>
              <button type="button" className="secondary-action" onClick={() => setEditingId(null)}>
                <X size={15} />
                취소
              </button>
            </div>
          </form>
        ) : (
          <article key={entry.id} className="entry-row">
            <div>
              <strong>{entry.memo}</strong>
              <span>
                {[entry.date, entry.category, entry.payerName, meetupLabel(meetups.find((meetup) => meetup.id === entry.meetupId))]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {splitSummary.label && (
                <small
                  className="expense-split-label"
                  title={splitSummary.names.length > 0 ? splitSummary.names.join(', ') : undefined}
                >
                  {splitSummary.label}
                </small>
              )}
            </div>
            <EntryAmount amount={-entry.amount} balanceAfter={balanceAfter} />
            {editable && (
              <div className="entry-row-actions">
                <button
                  type="button"
                  className="secondary-action icon-action"
                  aria-label={`${entry.memo} 수정`}
                  onClick={() => setEditingId(entry.id)}
                >
                  <Pencil size={15} />
                </button>
                <button type="button" className="danger-action" aria-label={`${entry.memo} 삭제`} onClick={() => onDelete(entry.id)}>
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </article>
        )
      })}
      {rows.length > baseVisibleCount && (
        <div className="entry-list-pagination">
          {hiddenCount > 0 ? (
            <button
              type="button"
              className="secondary-action"
              onClick={() =>
                setListView({
                  rowIdentity,
                  baseVisibleCount,
                  visibleCount: Math.min(visibleCount + baseVisibleCount, rows.length),
                })
              }
            >
              {hiddenCount}건 더 보기
            </button>
          ) : (
            <button
              type="button"
              className="secondary-action"
              onClick={() => setListView({ rowIdentity, baseVisibleCount, visibleCount: baseVisibleCount })}
            >
              접기
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function EntryAmount({ amount, balanceAfter }: { amount: number; balanceAfter: number }) {
  return (
    <div className={`entry-amount-stack${amount < 0 ? ' outflow' : ''}`}>
      <b>{krw.format(amount)}</b>
      <small>잔액 {krw.format(balanceAfter)}</small>
    </div>
  )
}

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={active} className={active ? 'tab active' : 'tab'} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

export default LedgerView
