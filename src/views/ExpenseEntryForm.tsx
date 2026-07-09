import { CheckCircle2, ReceiptText } from 'lucide-react'
import type { FormEvent } from 'react'
import { meetupLabel } from '../lib/calendarUtils'
import type { MeetupRecord, Participant } from '../groupTypes'

export function ExpenseEntryForm({
  activeParticipants,
  formError,
  recentMeetups,
  isMobileLayout,
  onSubmit,
}: {
  activeParticipants: Participant[]
  formError: string | null
  recentMeetups: MeetupRecord[]
  isMobileLayout: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const defaultPayerName = activeParticipants[0]?.nickname ?? ''

  return (
    <details className="ledger-entry-collapsible expense-entry-collapsible" open={isMobileLayout ? undefined : true}>
      <summary>
        <ReceiptText size={15} />
        사용 추가
      </summary>
      <form className="ledger-form expense" onSubmit={onSubmit}>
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
          <select name="payerName" defaultValue={defaultPayerName} disabled={activeParticipants.length === 0}>
            {activeParticipants.length === 0 ? (
              <option value="">멤버 없음</option>
            ) : (
              activeParticipants.map((member) => (
                <option key={member.id} value={member.nickname}>
                  {member.nickname}
                </option>
              ))
            )}
          </select>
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
        {formError && <p className="form-error ledger-form-error">{formError}</p>}
      </form>
    </details>
  )
}
