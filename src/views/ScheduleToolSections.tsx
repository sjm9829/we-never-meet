import { CalendarPlus, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { formatSpecialDaySummary } from '../lib/calendarUtils'
import type { GroupState } from '../groupTypes'
import { MeetupEntryList } from './viewShared'
import { sortMeetupsByRecentDate } from '../lib/participantUtils'
import type { SpecialDayDraft } from '../types/ui'

type OpenRecordAddRow = 'specialDay' | 'meetup' | null

export function ScheduleToolSections({
  canManageLedger,
  group,
  isMobileLayout,
  mobileSectionOpen,
  showMeetupTools,
  showSpecialDayTools,
  specialDayDraft,
  onAddSpecialDay,
  onChangeSpecialDayDraft,
  onCloseMobileScheduleTool,
  onCreateMeetup,
  onDeleteMeetup,
  onDeleteSpecialDay,
  onUpdateMeetup,
  onUpdateSpecialDay,
}: {
  canManageLedger: boolean
  group: GroupState
  isMobileLayout: boolean
  mobileSectionOpen: boolean | undefined
  showMeetupTools: boolean
  showSpecialDayTools: boolean
  specialDayDraft: SpecialDayDraft
  onAddSpecialDay: () => void
  onChangeSpecialDayDraft: (field: keyof SpecialDayDraft, value: string | boolean) => void
  onCloseMobileScheduleTool: () => void
  onCreateMeetup: (event: FormEvent<HTMLFormElement>) => void
  onDeleteMeetup: (id: string) => void
  onDeleteSpecialDay: (id: string) => void
  onUpdateMeetup: (id: string, entry: { title: string; date: string; place: string; memo: string }) => void
  onUpdateSpecialDay: (
    id: string,
    entry: { date: string; title: string; place: string; memo: string; repeatsYearly: boolean },
  ) => boolean
}) {
  const [editingSpecialDayId, setEditingSpecialDayId] = useState<string | null>(null)
  const [openRecordAddRow, setOpenRecordAddRow] = useState<OpenRecordAddRow>(null)
  const recentMeetups = useMemo(() => sortMeetupsByRecentDate(group.meetups), [group.meetups])

  if (!canManageLedger || (!showSpecialDayTools && !showMeetupTools)) return null

  return (
    <div className="schedule-tools-grid">
      {showSpecialDayTools && (
        <details className="mobile-collapsible-section schedule-tool-section" open={mobileSectionOpen ?? true}>
          <summary>
            <span>특별한 날</span>
            <small>{group.specialDays.length}개</small>
          </summary>
          {isMobileLayout && (
            <button type="button" className="mobile-tool-close" onClick={onCloseMobileScheduleTool}>
              <X size={15} />
              닫기
            </button>
          )}
          <section className="record-panel-inline">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3>특별한 날</h3>
                </div>
                <button
                  type="button"
                  className={`record-add-toggle${openRecordAddRow === 'specialDay' ? ' is-active' : ''}`}
                  aria-label="특별한 날 추가"
                  title="특별한 날 추가"
                  onClick={() => setOpenRecordAddRow((current) => (current === 'specialDay' ? null : 'specialDay'))}
                >
                  <Plus size={14} />
                  추가
                </button>
              </div>
              <div className="record-list special-day-list">
                {openRecordAddRow === 'specialDay' && (
                  <div className="entry-row entry-add-form special-day-add-row">
                    <input
                      name="date"
                      type="date"
                      aria-label="특별한 날 날짜"
                      value={specialDayDraft.date}
                      onChange={(event) => onChangeSpecialDayDraft('date', event.currentTarget.value)}
                    />
                    <input
                      name="title"
                      placeholder="예: 생일"
                      value={specialDayDraft.title}
                      onChange={(event) => onChangeSpecialDayDraft('title', event.currentTarget.value)}
                    />
                    <input
                      name="place"
                      placeholder="장소"
                      value={specialDayDraft.place}
                      onChange={(event) => onChangeSpecialDayDraft('place', event.currentTarget.value)}
                    />
                    <input
                      name="memo"
                      placeholder="메모"
                      value={specialDayDraft.memo}
                      onChange={(event) => onChangeSpecialDayDraft('memo', event.currentTarget.value)}
                    />
                    <label className="checkbox-control">
                      <input
                        type="checkbox"
                        checked={specialDayDraft.repeatsYearly}
                        onChange={(event) => onChangeSpecialDayDraft('repeatsYearly', event.currentTarget.checked)}
                      />
                      매년
                    </label>
                    <button
                      type="button"
                      className="primary-action"
                      onClick={() => {
                        const shouldClose = Boolean(specialDayDraft.date.trim() && specialDayDraft.title.trim())
                        onAddSpecialDay()
                        if (shouldClose) setOpenRecordAddRow(null)
                      }}
                    >
                      <CalendarPlus size={16} />
                      추가
                    </button>
                  </div>
                )}
                {group.specialDays.length === 0 ? (
                  <article>
                    <div>
                      <strong>등록된 특별한 날 없음</strong>
                    </div>
                  </article>
                ) : (
                  group.specialDays.map((specialDay) => (
                    editingSpecialDayId === specialDay.id ? (
                      <form
                        key={specialDay.id}
                        className="entry-row entry-edit-form special-day"
                        onSubmit={(event) => {
                          event.preventDefault()
                          const data = new FormData(event.currentTarget)
                          const updated = onUpdateSpecialDay(specialDay.id, {
                            date: String(data.get('date') ?? '').trim(),
                            title: String(data.get('title') ?? '').trim(),
                            place: String(data.get('place') ?? '').trim(),
                            memo: String(data.get('memo') ?? '').trim(),
                            repeatsYearly: data.get('repeatsYearly') === 'on',
                          })
                          if (updated !== false) setEditingSpecialDayId(null)
                        }}
                      >
                        <input name="date" type="date" aria-label="특별한 날 날짜" defaultValue={specialDay.date} />
                        <input name="title" placeholder="예: 기념일" defaultValue={specialDay.title} />
                        <input name="place" placeholder="장소" defaultValue={specialDay.place ?? ''} />
                        <input name="memo" placeholder="메모" defaultValue={specialDay.memo ?? ''} />
                        <label className="checkbox-control">
                          <input type="checkbox" name="repeatsYearly" defaultChecked={Boolean(specialDay.repeatsYearly)} />
                          매년
                        </label>
                        <div className="entry-edit-actions">
                          <button type="submit" className="primary-action icon-action" aria-label="저장" title="저장">
                            <CheckCircle2 size={15} />
                          </button>
                          <button type="button" className="secondary-action icon-action" aria-label="취소" title="취소" onClick={() => setEditingSpecialDayId(null)}>
                            <X size={15} />
                          </button>
                        </div>
                      </form>
                    ) : (
                      <article key={specialDay.id} className="entry-row special-day-entry-row">
                        <div>
                          <strong>{specialDay.title}</strong>
                          <span>{formatSpecialDaySummary(specialDay)}</span>
                        </div>
                        <div className="entry-row-actions">
                          <button
                            type="button"
                            className="secondary-action icon-action"
                            aria-label={`${specialDay.title} 수정`}
                            onClick={() => setEditingSpecialDayId(specialDay.id)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button type="button" className="danger-action" aria-label={`${specialDay.title} 삭제`} onClick={() => onDeleteSpecialDay(specialDay.id)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </article>
                    )
                  ))
                )}
              </div>
            </div>
          </section>
        </details>
      )}

      {showMeetupTools && (
        <details className="mobile-collapsible-section schedule-tool-section" open={mobileSectionOpen ?? true}>
          <summary>
            <span>모임 기록</span>
            <small>{group.meetups.length}개</small>
          </summary>
          {isMobileLayout && (
            <button type="button" className="mobile-tool-close" onClick={onCloseMobileScheduleTool}>
              <X size={15} />
              닫기
            </button>
          )}
          <section className="record-panel-inline">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3>모임 기록</h3>
                </div>
                <button
                  type="button"
                  className={`record-add-toggle${openRecordAddRow === 'meetup' ? ' is-active' : ''}`}
                  aria-label="모임 기록 추가"
                  title="모임 기록 추가"
                  onClick={() => setOpenRecordAddRow((current) => (current === 'meetup' ? null : 'meetup'))}
                >
                  <Plus size={14} />
                  추가
                </button>
              </div>
              <MeetupEntryList
                entries={recentMeetups}
                editable={canManageLedger}
                onDelete={onDeleteMeetup}
                onUpdate={onUpdateMeetup}
                addRow={
                  openRecordAddRow === 'meetup' ? (
                    <form
                      className="entry-row entry-add-form meetup-add-row"
                      onSubmit={(event) => {
                        onCreateMeetup(event)
                        setOpenRecordAddRow(null)
                      }}
                    >
                      <input name="date" type="date" aria-label="모임 날짜" required />
                      <input name="title" placeholder="모임 이름" required />
                      <input name="place" placeholder="장소" />
                      <input name="memo" placeholder="메모" />
                      <button type="submit" className="primary-action">
                        <CalendarPlus size={16} />
                        추가
                      </button>
                    </form>
                  ) : undefined
                }
              />
            </div>
          </section>
        </details>
      )}
    </div>
  )
}
