import { CheckCircle2, Pencil, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { meetupLabel } from '../lib/calendarUtils'
import type { ExpenseEntry, MeetupRecord, Participant } from '../groupTypes'
import { summarizeExpenseSplit } from '../lib/ledgerUtils'
import { sortMeetupsByRecentDate } from '../lib/participantUtils'
import { useMobileLayout } from '../hooks/useMobileLayout'

const krw = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
})

export type ExpenseLedgerRow = {
  entry: ExpenseEntry
  balanceAfter: number
}

function EntryAmount({ amount, balanceAfter }: { amount: number; balanceAfter: number }) {
  return (
    <div className={`entry-amount-stack${amount < 0 ? ' outflow' : ''}`}>
      <b>{krw.format(amount)}</b>
      <small>잔액 {krw.format(balanceAfter)}</small>
    </div>
  )
}

export function ExpenseEntryList({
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
  const activeParticipantNames = useMemo(() => activeParticipants.map((member) => member.nickname), [activeParticipants])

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
            <select name="payerName" defaultValue={entry.payerName} aria-label="결제자">
              {!activeParticipantNames.includes(entry.payerName) && entry.payerName && (
                <option value={entry.payerName}>{entry.payerName}</option>
              )}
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
