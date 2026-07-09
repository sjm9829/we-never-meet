import { BanknoteArrowDown, CheckCircle2, ClipboardList, Settings } from 'lucide-react'
import { useState } from 'react'
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import type { Participant } from '../groupTypes'
import { currentMonth } from '../lib/calendarUtils'
import type { DueLedgerFilters } from '../hooks/useLedgerFilters'
import { participantLabel } from '../lib/participantUtils'

type DueToolPanel = 'bulk' | 'income' | 'filters' | null

export function LedgerDueTools({
  activeDueFilterCount,
  activeParticipants,
  bulkDueFormError,
  canManageLedger,
  dueFormError,
  dueFilters,
  filteredIncomeEntryCount,
  incomeFormError,
  isMobileLayout,
  participants,
  resetDueFilters,
  setDueFilters,
  totalIncomeEntryCount,
  onAddBulkDues,
  onAddDue,
  onAddIncome,
}: {
  activeDueFilterCount: number
  activeParticipants: Participant[]
  bulkDueFormError: string | null
  canManageLedger: boolean
  dueFormError: string | null
  dueFilters: DueLedgerFilters
  filteredIncomeEntryCount: number
  incomeFormError: string | null
  isMobileLayout: boolean
  participants: Participant[]
  resetDueFilters: () => void
  setDueFilters: Dispatch<SetStateAction<DueLedgerFilters>>
  totalIncomeEntryCount: number
  onAddBulkDues: (event: FormEvent<HTMLFormElement>) => void
  onAddDue: (event: FormEvent<HTMLFormElement>) => void
  onAddIncome: (event: FormEvent<HTMLFormElement>) => void
}) {
  const [dueToolPanel, setDueToolPanel] = useState<DueToolPanel>(null)

  return (
    <>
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
            {dueFormError && <p className="form-error ledger-form-error">{dueFormError}</p>}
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
            {bulkDueFormError && <p className="form-error ledger-form-error">{bulkDueFormError}</p>}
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
            {incomeFormError && <p className="form-error ledger-form-error">{incomeFormError}</p>}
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
                {participants.map((member) => (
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
    </>
  )
}
