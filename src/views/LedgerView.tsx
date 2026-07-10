import {
  BanknoteArrowDown,
  CalendarPlus,
  ClipboardList,
  Copy,
  Landmark,
  PiggyBank,
  ReceiptText,
  Settings,
} from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { isMonth, meetupLabel } from '../lib/calendarUtils'
import type { GroupState, LedgerTab, MeetupRecord, Participant, PaymentGuide } from '../groupTypes'
import { MeetupEntryList, Metric } from './viewShared'
import { useMobileLayout } from '../hooks/useMobileLayout'
import { DueTargetDialog, MemberDueDetailDialog } from './LedgerDialogs'
import { LedgerDueTools } from './LedgerDueTools'
import { ExpenseEntryList } from './ExpenseEntryList'
import { ExpenseEntryForm } from './ExpenseEntryForm'
import { IncomeLedgerEntryList } from './IncomeLedgerEntryList'
import { LedgerTabButton } from './LedgerTabButton'
import { useLedgerFilters } from '../hooks/useLedgerFilters'

type LedgerTabDefinition = {
  id: LedgerTab
  label: string
  icon: ReactNode
}

type LedgerFormErrorKey = 'due' | 'bulkDue' | 'income' | 'expense' | 'meetup'

type LedgerFormErrors = Record<LedgerFormErrorKey, string | null>

const emptyLedgerFormErrors: LedgerFormErrors = {
  due: null,
  bulkDue: null,
  income: null,
  expense: null,
  meetup: null,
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

function hasPaymentGuide(paymentGuide: PaymentGuide) {
  return Boolean(paymentGuide.bankName || paymentGuide.accountNumber || paymentGuide.accountHolder || paymentGuide.memo)
}

function paymentGuideText(paymentGuide: PaymentGuide) {
  return [
    [paymentGuide.bankName, paymentGuide.accountNumber].filter(Boolean).join(' '),
    paymentGuide.accountHolder ? `예금주: ${paymentGuide.accountHolder}` : '',
    paymentGuide.memo,
  ]
    .filter(Boolean)
    .join('\n')
}

function LedgerView({
  copied,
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
  onCopyPaymentGuide,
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
  copied: string | null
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
  onCopyPaymentGuide: (value: string) => void | Promise<void>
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
  const [isDueDetailOpen, setIsDueDetailOpen] = useState(false)
  const [isDueTargetDialogOpen, setIsDueTargetDialogOpen] = useState(false)
  const [formErrors, setFormErrors] = useState<LedgerFormErrors>(emptyLedgerFormErrors)
  const isMobileLayout = useMobileLayout()
  const {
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
  } = useLedgerFilters(group, activeParticipants)
  const hasPaymentInfo = hasPaymentGuide(group.paymentGuide)
  const expenseTotalByMeetupId = new Map<string, { count: number; total: number }>()
  group.expenses.forEach((entry) => {
    if (!entry.meetupId) return
    const current = expenseTotalByMeetupId.get(entry.meetupId) ?? { count: 0, total: 0 }
    expenseTotalByMeetupId.set(entry.meetupId, { count: current.count + 1, total: current.total + entry.amount })
  })

  function showMeetupExpenses(meetup: MeetupRecord) {
    setExpenseFilters({
      payerName: '',
      category: '',
      meetupId: meetup.id,
      month: '',
      startDate: '',
      endDate: '',
      query: '',
    })
    onChangeTab('expenses')
  }

  function meetupExpenseSummary(meetup: MeetupRecord) {
    const summary = expenseTotalByMeetupId.get(meetup.id)
    if (!summary) return '연결된 사용내역 없음'
    return `사용내역 ${summary.count}건 · ${krw.format(summary.total)}`
  }

  function setFormError(key: LedgerFormErrorKey, message: string | null) {
    setFormErrors((errors) => ({ ...errors, [key]: message }))
  }

  function submitDue(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    const participantId = String(data.get('participantId') ?? '')
    const amount = Number(data.get('amount') ?? 0)
    if (!participantId) {
      event.preventDefault()
      setFormError('due', '멤버를 선택하세요.')
      return
    }
    if (amount <= 0) {
      event.preventDefault()
      setFormError('due', '금액을 입력하세요.')
      return
    }
    setFormError('due', null)
    onAddDue(event)
  }

  function submitBulkDues(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    const participantIds = data.getAll('participantIds').map(String).filter(Boolean)
    const amount = Number(data.get('amount') ?? 0)
    const startMonth = String(data.get('startMonth') ?? '').trim()
    const endMonth = String(data.get('endMonth') ?? '').trim()
    if (participantIds.length === 0) {
      event.preventDefault()
      setFormError('bulkDue', '등록할 멤버를 선택하세요.')
      return
    }
    if (!isMonth(startMonth) || !isMonth(endMonth)) {
      event.preventDefault()
      setFormError('bulkDue', '시작 월과 종료 월을 선택하세요.')
      return
    }
    if (startMonth > endMonth) {
      event.preventDefault()
      setFormError('bulkDue', '종료 월은 시작 월 이후여야 합니다.')
      return
    }
    if (amount <= 0) {
      event.preventDefault()
      setFormError('bulkDue', '금액을 입력하세요.')
      return
    }
    setFormError('bulkDue', null)
    onAddBulkDues(event)
  }

  function submitIncome(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    const amount = Number(data.get('amount') ?? 0)
    if (amount <= 0) {
      event.preventDefault()
      setFormError('income', '금액을 입력하세요.')
      return
    }
    setFormError('income', null)
    onAddIncome(event)
  }

  function submitExpense(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    const payerName = String(data.get('payerName') ?? '').trim()
    const amount = Number(data.get('amount') ?? 0)
    const category = String(data.get('category') ?? '').trim()
    const date = String(data.get('date') ?? '').trim()
    const selectedSplitIds = data.getAll('splitParticipantIds').map(String).filter(Boolean)
    if (activeParticipants.length === 0) {
      event.preventDefault()
      setFormError('expense', '정산할 멤버가 없습니다.')
      return
    }
    if (!payerName) {
      event.preventDefault()
      setFormError('expense', '결제자를 선택하세요.')
      return
    }
    if (!date) {
      event.preventDefault()
      setFormError('expense', '날짜를 선택하세요.')
      return
    }
    if (amount <= 0) {
      event.preventDefault()
      setFormError('expense', '금액을 입력하세요.')
      return
    }
    if (!category) {
      event.preventDefault()
      setFormError('expense', '분류를 입력하세요.')
      return
    }
    if (selectedSplitIds.length === 0) {
      event.preventDefault()
      setFormError('expense', '정산 대상을 한 명 이상 선택하세요.')
      return
    }
    setFormError('expense', null)
    onAddExpense(event)
  }

  function submitMeetup(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    if (!title) {
      event.preventDefault()
      setFormError('meetup', '모임 이름을 입력하세요.')
      return
    }
    setFormError('meetup', null)
    onCreateMeetup(event)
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
      {(hasPaymentInfo || canManageLedger) && (
        <section className={`payment-guide-panel${hasPaymentInfo ? '' : ' is-empty'}`} aria-label="납부 안내">
          <div className="payment-guide-heading">
            <Landmark size={18} />
            <div>
              <strong>납부 안내</strong>
              <span>{hasPaymentInfo ? '회비 입금 정보' : '모임 관리에서 계좌와 안내 문구를 저장하세요.'}</span>
            </div>
          </div>
          {hasPaymentInfo && (
            <>
              <dl className="payment-guide-details">
                {group.paymentGuide.bankName && (
                  <div>
                    <dt>은행</dt>
                    <dd>{group.paymentGuide.bankName}</dd>
                  </div>
                )}
                {group.paymentGuide.accountNumber && (
                  <div>
                    <dt>계좌</dt>
                    <dd>{group.paymentGuide.accountNumber}</dd>
                  </div>
                )}
                {group.paymentGuide.accountHolder && (
                  <div>
                    <dt>예금주</dt>
                    <dd>{group.paymentGuide.accountHolder}</dd>
                  </div>
                )}
              </dl>
              {group.paymentGuide.memo && <p>{group.paymentGuide.memo}</p>}
              <button type="button" className="secondary-action" onClick={() => onCopyPaymentGuide(paymentGuideText(group.paymentGuide))}>
                <Copy size={15} />
                안내 복사
              </button>
              {copied === 'paymentGuide' && <small>납부 안내가 클립보드에 복사됐습니다.</small>}
            </>
          )}
        </section>
      )}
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
            <LedgerTabButton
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
            <LedgerDueTools
              activeDueFilterCount={activeDueFilterCount}
              activeParticipants={activeParticipants}
              bulkDueFormError={formErrors.bulkDue}
              canManageLedger={canManageLedger}
              dueFormError={formErrors.due}
              dueFilters={dueFilters}
              filteredIncomeEntryCount={filteredIncomeEntryCount}
              incomeFormError={formErrors.income}
              isMobileLayout={isMobileLayout}
              participants={group.participants}
              resetDueFilters={resetDueFilters}
              setDueFilters={setDueFilters}
              totalIncomeEntryCount={totalIncomeEntryCount}
              onAddBulkDues={submitBulkDues}
              onAddDue={submitDue}
              onAddIncome={submitIncome}
            />
            <p className="ledger-result-summary">
              납부내역 {filteredDues.length}건
              {filteredIncomes.length > 0 ? ` · 기타 수입 ${filteredIncomes.length}건` : ''}을 표시 중입니다.
            </p>
            {totalIncomeEntryCount === 0 && (
              <LedgerEmptyState
                title="아직 납부내역이 없습니다"
                description={canManageLedger ? '목표액을 정한 뒤 납부 추가나 일괄 등록으로 첫 회비를 기록하세요.' : '총무가 납부내역을 입력하면 여기에 표시됩니다.'}
              />
            )}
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
              <ExpenseEntryForm
                activeParticipants={activeParticipants}
                formError={formErrors.expense}
                recentMeetups={recentMeetups}
                isMobileLayout={isMobileLayout}
                onSubmit={submitExpense}
              />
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
            {group.expenses.length === 0 && (
              <LedgerEmptyState
                title="아직 사용내역이 없습니다"
                description={canManageLedger ? '모임 비용이 생기면 사용 추가로 결제자와 정산 대상을 기록하세요.' : '총무가 사용내역을 입력하면 여기에 표시됩니다.'}
              />
            )}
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
                <form className="record-form ledger-record-form" onSubmit={submitMeetup}>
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
                  {formErrors.meetup && <p className="form-error ledger-form-error">{formErrors.meetup}</p>}
                </form>
              </details>
            )}
            <MeetupEntryList
              entries={ledgerMeetups}
              editable={canManageLedger}
              getMeta={meetupExpenseSummary}
              onDelete={onDeleteMeetup}
              onUpdate={onUpdateMeetup}
              onViewExpenses={showMeetupExpenses}
            />
          </div>
        )}
      </section>
    </div>
  )
}

function LedgerEmptyState({ title, description }: { title: string; description: string }) {
  return (
    <article className="ledger-empty-state">
      <strong>{title}</strong>
      <span>{description}</span>
    </article>
  )
}

export default LedgerView
