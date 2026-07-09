import { CheckCircle2, Pencil, ReceiptText, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { MeetupRecord } from '../groupTypes'
import { useMobileLayout } from '../hooks/useMobileLayout'

export function Metric({
  icon,
  label,
  value,
  caption,
  tone,
}: {
  icon: ReactNode
  label: string
  value: string
  caption: string
  tone?: 'primary'
}) {
  return (
    <article className={`metric${tone ? ` is-${tone}` : ''}`}>
      <div className="metric-icon">{icon}</div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{caption}</small>
      </div>
    </article>
  )
}

export function MeetupEntryList({
  entries,
  editable,
  getMeta,
  onDelete,
  onUpdate,
  onViewExpenses,
  addRow,
}: {
  entries: MeetupRecord[]
  editable: boolean
  getMeta?: (entry: MeetupRecord) => string
  onDelete: (id: string) => void
  onUpdate: (id: string, entry: { title: string; date: string; place: string; memo: string }) => void
  onViewExpenses?: (entry: MeetupRecord) => void
  addRow?: ReactNode
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const isMobileLayout = useMobileLayout()
  const baseVisibleCount = isMobileLayout ? 5 : 8
  const rowIdentity = entries.map((entry) => entry.id).join('|')
  const [listView, setListView] = useState({ rowIdentity, baseVisibleCount, visibleCount: baseVisibleCount })
  const visibleCount =
    listView.rowIdentity === rowIdentity && listView.baseVisibleCount === baseVisibleCount
      ? listView.visibleCount
      : baseVisibleCount
  const visibleEntries = entries.slice(0, visibleCount)
  const hiddenCount = Math.max(entries.length - visibleEntries.length, 0)

  function submitEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onUpdate(id, {
      title: String(data.get('title') ?? '').trim(),
      date: String(data.get('date') ?? '').trim(),
      place: String(data.get('place') ?? '').trim(),
      memo: String(data.get('memo') ?? '').trim(),
    })
    setEditingId(null)
  }

  return (
    <div className="record-list ledger-record-list">
      {addRow}
      {entries.length === 0 && !addRow && (
        <article className="entry-row empty-entry-row">
          <div>
            <strong>등록된 모임 기록 없음</strong>
            <span>모임을 추가하면 최근 기록이 여기에 표시됩니다.</span>
          </div>
        </article>
      )}
      {visibleEntries.map((meetup) =>
        editingId === meetup.id ? (
          <form key={meetup.id} className="entry-row entry-edit-form meetup" onSubmit={(event) => submitEdit(event, meetup.id)}>
            <input name="date" type="date" defaultValue={meetup.date ?? ''} />
            <input name="title" placeholder="모임 이름" defaultValue={meetup.title} />
            <input name="place" placeholder="장소" defaultValue={meetup.place} />
            <input name="memo" placeholder="메모" defaultValue={meetup.memo} />
            <div className="entry-edit-actions">
              <button type="submit" className="primary-action icon-action" aria-label="저장" title="저장">
                <CheckCircle2 size={15} />
              </button>
              <button type="button" className="secondary-action icon-action" aria-label="취소" title="취소" onClick={() => setEditingId(null)}>
                <X size={15} />
              </button>
            </div>
          </form>
        ) : (
          <article key={meetup.id} className="entry-row meetup-entry-row">
            <div>
              <strong>{meetup.title}</strong>
              <span>
                {meetup.date || '날짜 미정'}
                {meetup.place ? ` · ${meetup.place}` : ''}
                {meetup.memo ? ` · ${meetup.memo}` : ''}
              </span>
              {getMeta && <small>{getMeta(meetup)}</small>}
            </div>
            {(editable || onViewExpenses) && (
              <div className="entry-row-actions">
                {onViewExpenses && (
                  <button
                    type="button"
                    className="secondary-action icon-action"
                    aria-label={`${meetup.title} 사용내역 보기`}
                    onClick={() => onViewExpenses(meetup)}
                  >
                    <ReceiptText size={15} />
                  </button>
                )}
                {editable && (
                  <>
                    <button
                      type="button"
                      className="secondary-action icon-action"
                      aria-label={`${meetup.title} 수정`}
                      onClick={() => setEditingId(meetup.id)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button type="button" className="danger-action" aria-label={`${meetup.title} 삭제`} onClick={() => onDelete(meetup.id)}>
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            )}
          </article>
        ),
      )}
      {entries.length > baseVisibleCount && (
        <div className="entry-list-pagination">
          {hiddenCount > 0 ? (
            <button
              type="button"
              className="secondary-action"
              onClick={() =>
                setListView({
                  rowIdentity,
                  baseVisibleCount,
                  visibleCount: Math.min(visibleCount + baseVisibleCount, entries.length),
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
