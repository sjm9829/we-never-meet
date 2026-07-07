import { CheckCircle2, Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { IncomeEntry, LedgerEntry, Participant } from '../groupTypes'
import { participantLabel, useMobileLayout } from './viewUtils'

const krw = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
})

export type IncomeLedgerRow =
  | { type: 'due'; entry: LedgerEntry; order: number; balanceAfter: number }
  | { type: 'income'; entry: IncomeEntry; order: number; balanceAfter: number }

function EntryAmount({ amount, balanceAfter }: { amount: number; balanceAfter: number }) {
  return (
    <div className={`entry-amount-stack${amount < 0 ? ' outflow' : ''}`}>
      <b>{krw.format(amount)}</b>
      <small>잔액 {krw.format(balanceAfter)}</small>
    </div>
  )
}

export function IncomeLedgerEntryList({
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
