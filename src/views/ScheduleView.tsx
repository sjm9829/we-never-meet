import {
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  MousePointer2,
  Pencil,
  StickyNote,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, PointerEvent as ReactPointerEvent } from 'react'
import { DateNotes, MonthlyDateNotes, MonthNavigator } from '../components/calendarShared'
import {
  calendarDayClass,
  formatMonthLabel,
  formatSpecialDaySummary,
  meetupLabel,
  meetupsForDate,
  specialDaysForDate,
  weekdayToneClass,
  type CalendarCell,
} from '../calendarUtils'
import type { GroupState, MemberNote, MeetupRecord, Participant, SpecialDay } from '../groupTypes'
import { MeetupEntryList, Metric } from './viewShared'
import { sortMeetupsByRecentDate, today, useMobileLayout } from './viewUtils'

export type SpecialDayDraft = {
  date: string
  title: string
  place: string
  memo: string
  repeatsYearly: boolean
}

export type MobileScheduleTool = 'specialDays' | 'meetups' | null

export type DateRecommendation = {
  date: string
  weekday: number
  availableMembers: Participant[]
  isAllAvailable: boolean
}

type AvailabilityDrag = {
  dates: Set<string>
  pointerId: number
  select: boolean
}

function formatKoreanMonthDay(date: string, weekday: number) {
  const [, month, day] = date.split('-')
  return `${Number(month)}월 ${Number(day)}일 (${['일', '월', '화', '수', '목', '금', '토'][weekday]})`
}

function availableParticipantsForDate(group: GroupState, date: string) {
  const seen = new Set<string>()
  return group.availability.flatMap((entry) => {
    if (entry.date !== date || seen.has(entry.participantId)) return []
    const participant = group.participants.find((member) => member.id === entry.participantId && !member.leftAt)
    if (!participant) return []
    seen.add(entry.participantId)
    return [participant]
  })
}

function dateTitle(cell: CalendarCell, specialDays: SpecialDay[], meetups: MeetupRecord[]) {
  return [
    cell.holidayName,
    ...specialDays.map((specialDay) => `${specialDay.title}${specialDay.place?.trim() ? ` · ${specialDay.place.trim()}` : ''}${specialDay.memo?.trim() ? ` · ${specialDay.memo.trim()}` : ''}`),
    ...meetups.map((meetup) => meetupLabel(meetup)),
  ]
    .filter(Boolean)
    .join(' · ')
}

function BestDateSummary({
  recommendations,
  onFocusDate,
}: {
  recommendations: DateRecommendation[]
  onFocusDate: (date: string) => void
}) {
  return (
    <div className="best-date-summary" aria-label="추천 날짜">
      {recommendations.length === 0 ? (
        <p>아직 가능한 날짜가 없습니다.</p>
      ) : (
        <div className="best-date-list">
          {recommendations.map((recommendation, index) => (
            <button
              key={recommendation.date}
              type="button"
              className={index === 0 ? 'is-top' : undefined}
              onClick={() => onFocusDate(recommendation.date)}
            >
              <strong>{formatKoreanMonthDay(recommendation.date, recommendation.weekday)}</strong>
              {index === 0 ? (
                <em>{recommendation.isAllAvailable ? '최대 · 전원 가능' : `최대 · ${recommendation.availableMembers.length}명`}</em>
              ) : recommendation.isAllAvailable ? (
                <em>전원 가능</em>
              ) : (
                <em>{recommendation.availableMembers.length}명 가능</em>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function CalendarDayMobileSummary({
  specialDays,
  meetups,
  availableMembers,
}: {
  specialDays: SpecialDay[]
  meetups: MeetupRecord[]
  availableMembers: Participant[]
}) {
  if (specialDays.length === 0 && meetups.length === 0 && availableMembers.length === 0) return null

  return (
    <div className="calendar-mobile-summary" aria-label="날짜 요약">
      <div className="calendar-mobile-badges">
        {availableMembers.length > 0 && <span className="mobile-availability-chip">{availableMembers.length}명</span>}
        {specialDays.length > 0 && (
          <span
            className="mobile-note-badge special"
            title={specialDays.map((specialDay) => specialDay.title).join(', ')}
            aria-label={`기념일 ${specialDays.length}개`}
          >
            기념
          </span>
        )}
        {meetups.length > 0 && (
          <span
            className="mobile-note-badge meetup"
            title={meetups.map((meetup) => meetup.title).join(', ')}
            aria-label={`모임 ${meetups.length}개`}
          >
            모임
          </span>
        )}
      </div>
    </div>
  )
}

function MobileDateDetail({
  cell,
  availableMembers,
  specialDays,
  meetups,
}: {
  cell: CalendarCell
  availableMembers: Participant[]
  specialDays: SpecialDay[]
  meetups: MeetupRecord[]
}) {
  const notes = [
    ...(cell.holidayName ? [{ id: 'holiday', label: '공휴일', title: cell.holidayName }] : []),
    ...specialDays.map((specialDay) => ({ id: specialDay.id, label: specialDay.repeatsYearly ? '매년' : '기념일', title: specialDay.title })),
    ...meetups.map((meetup) => ({ id: meetup.id, label: '모임', title: meetup.title })),
  ]

  return (
    <div className="mobile-date-detail" aria-live="polite">
      <div className="mobile-date-detail-header">
        <strong>{formatKoreanMonthDay(cell.date, cell.weekday)}</strong>
        <span>{availableMembers.length > 0 ? `${availableMembers.length}명 가능` : '가능 표시 없음'}</span>
      </div>
      <div className="mobile-date-detail-body">
        <div>
          <b>가능 멤버</b>
          {availableMembers.length > 0 ? (
            <p>
              {availableMembers.map((member) => (
                <span key={member.id}>
                  <i style={{ background: member.color }} aria-hidden="true" />
                  {member.nickname}
                </span>
              ))}
            </p>
          ) : (
            <p className="empty">아직 아무도 선택하지 않았습니다.</p>
          )}
        </div>
        {notes.length > 0 && (
          <div>
            <b>일정 정보</b>
            <ul>
              {notes.map((note) => (
                <li key={`${note.id}-${note.title}`}>
                  <em>{note.label}</em>
                  {note.title}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function ScheduleView({
  group,
  activeParticipantCount,
  calendarCells,
  month,
  participant,
  memberNoteDrafts,
  memberNotes,
  specialDayDraft,
  stats,
  canManageLedger,
  onChangeMonth,
  onChangeMemberNoteDraft,
  onMoveMonth,
  onAddSpecialDay,
  onChangeSpecialDayDraft,
  onCreateMeetup,
  onDeleteSpecialDay,
  onUpdateSpecialDay,
  onDeleteMeetup,
  onUpdateMeetup,
  mobileScheduleTool,
  onCloseMobileScheduleTool,
  onSaveMemberNote,
  onSetAvailabilityForDates,
  onToggleAvailability,
}: {
  group: GroupState
  activeParticipantCount: number
  calendarCells: CalendarCell[]
  month: string
  participant: Participant
  memberNoteDrafts: Record<string, string>
  memberNotes: MemberNote[]
  specialDayDraft: SpecialDayDraft
  stats: Array<{ participant: Participant; count: number; dues: number }>
  canManageLedger: boolean
  onChangeMonth: (month: string) => void
  onChangeMemberNoteDraft: (subjectParticipantId: string, note: string) => void
  onMoveMonth: (offset: number) => void
  onAddSpecialDay: () => void
  onChangeSpecialDayDraft: (field: keyof SpecialDayDraft, value: string | boolean) => void
  onCreateMeetup: (event: FormEvent<HTMLFormElement>) => void
  onDeleteSpecialDay: (id: string) => void
  onUpdateSpecialDay: (
    id: string,
    entry: { date: string; title: string; place: string; memo: string; repeatsYearly: boolean },
  ) => boolean
  onDeleteMeetup: (id: string) => void
  onUpdateMeetup: (id: string, entry: { title: string; date: string; place: string; memo: string }) => void
  mobileScheduleTool: MobileScheduleTool
  onCloseMobileScheduleTool: () => void
  onSaveMemberNote: (subjectParticipantId: string) => void
  onSetAvailabilityForDates: (dates: string[], selected: boolean) => void
  onToggleAvailability: (date: string) => void
}) {
  const isMobileLayout = useMobileLayout()
  const mobileSectionOpen = isMobileLayout ? undefined : true
  const showSpecialDayTools = !isMobileLayout || mobileScheduleTool === 'specialDays'
  const showMeetupTools = !isMobileLayout || mobileScheduleTool === 'meetups'
  const memberNoteMap = new Map(memberNotes.map((note) => [note.subjectParticipantId, note]))
  const [openMemberNoteId, setOpenMemberNoteId] = useState<string | null>(null)
  const [savedMemberNoteId, setSavedMemberNoteId] = useState<string | null>(null)
  const [editingSpecialDayId, setEditingSpecialDayId] = useState<string | null>(null)
  const [openRecordAddRow, setOpenRecordAddRow] = useState<'specialDay' | 'meetup' | null>(null)
  const [dragSelectMode, setDragSelectMode] = useState(false)
  const [availabilityDrag, setAvailabilityDrag] = useState<AvailabilityDrag | null>(null)
  const defaultFocusedDate = useMemo(() => {
    const currentDate = today()
    if (currentDate.startsWith(month) && calendarCells.some((cell) => cell.date === currentDate)) return currentDate
    return calendarCells.find((cell) => cell.isCurrentMonth)?.date ?? calendarCells[0]?.date ?? `${month}-01`
  }, [calendarCells, month])
  const [focusedDate, setFocusedDate] = useState(defaultFocusedDate)
  const savedMemberNoteTimeoutRef = useRef<number | null>(null)
  const ignoreNextCalendarClickRef = useRef(false)
  const participantAvailabilityDates = useMemo(
    () =>
      new Set(
        group.availability
          .filter((entry) => entry.participantId === participant.id)
          .map((entry) => entry.date),
      ),
    [group.availability, participant.id],
  )

  useEffect(() => {
    return () => {
      if (savedMemberNoteTimeoutRef.current) window.clearTimeout(savedMemberNoteTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (!availabilityDrag) return

    const finish = () => {
      onSetAvailabilityForDates([...availabilityDrag.dates], availabilityDrag.select)
      setAvailabilityDrag(null)
    }
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  }, [availabilityDrag, onSetAvailabilityForDates])

  function saveMemberNoteAndClose(memberId: string) {
    onSaveMemberNote(memberId)
    setOpenMemberNoteId(null)
    setSavedMemberNoteId(memberId)
    if (savedMemberNoteTimeoutRef.current) window.clearTimeout(savedMemberNoteTimeoutRef.current)
    savedMemberNoteTimeoutRef.current = window.setTimeout(() => setSavedMemberNoteId(null), 1400)
  }

  function startAvailabilityDrag(event: ReactPointerEvent<HTMLButtonElement>, date: string, selected: boolean) {
    if (event.button !== 0) return
    if (event.pointerType === 'touch' && !dragSelectMode) return
    event.preventDefault()
    setFocusedDate(date)
    ignoreNextCalendarClickRef.current = true
    setAvailabilityDrag({
      dates: new Set([date]),
      pointerId: event.pointerId,
      select: !selected,
    })
  }

  function moveAvailabilityDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!availabilityDrag || event.pointerId !== availabilityDrag.pointerId) return
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLButtonElement>('[data-calendar-date]')
    if (!target || !event.currentTarget.contains(target)) return
    const date = target.dataset.calendarDate
    if (!date || availabilityDrag.dates.has(date)) return
    setAvailabilityDrag({
      ...availabilityDrag,
      dates: new Set([...availabilityDrag.dates, date]),
    })
  }

  function clickCalendarDay(date: string) {
    setFocusedDate(date)
    if (ignoreNextCalendarClickRef.current) {
      ignoreNextCalendarClickRef.current = false
      return
    }
    onToggleAvailability(date)
  }

  function previewSelected(date: string) {
    if (!availabilityDrag?.dates.has(date)) return participantAvailabilityDates.has(date)
    return availabilityDrag.select
  }

  const visibleFocusedDate = focusedDate.startsWith(month) ? focusedDate : defaultFocusedDate
  const focusedCell = calendarCells.find((cell) => cell.date === visibleFocusedDate) ?? calendarCells.find((cell) => cell.date === defaultFocusedDate)
  const focusedAvailableMembers = focusedCell ? availableParticipantsForDate(group, focusedCell.date) : []
  const focusedSpecialDays = focusedCell ? specialDaysForDate(group.specialDays, focusedCell.date) : []
  const focusedMeetups = focusedCell ? meetupsForDate(group.meetups, focusedCell.date) : []
  const recentMeetups = useMemo(() => sortMeetupsByRecentDate(group.meetups), [group.meetups])
  const ownAvailabilityCount = group.availability.filter((entry) => entry.participantId === participant.id && entry.date.startsWith(month)).length
  const recommendedDates = useMemo(
    () =>
      calendarCells
        .filter((cell) => cell.isCurrentMonth)
        .map((cell) => ({
          date: cell.date,
          weekday: cell.weekday,
          availableMembers: availableParticipantsForDate(group, cell.date),
          isAllAvailable: activeParticipantCount > 0 && availableParticipantsForDate(group, cell.date).length === activeParticipantCount,
        }))
        .filter((candidate) => candidate.availableMembers.length > 0)
        .sort((left, right) => right.availableMembers.length - left.availableMembers.length || left.date.localeCompare(right.date))
        .slice(0, 3),
    [activeParticipantCount, calendarCells, group],
  )
  const topRecommendationDates = useMemo(() => {
    const topCount = recommendedDates[0]?.availableMembers.length ?? 0
    return new Set(
      recommendedDates
        .filter((recommendation) => recommendation.availableMembers.length === topCount)
        .map((recommendation) => recommendation.date),
    )
  }, [recommendedDates])
  const submittedParticipantCount = stats.filter((stat) => stat.count > 0).length

  return (
    <div className="screen-stack">
      <section className="metric-grid">
        <Metric
          icon={<UsersRound size={19} />}
          label="입장 멤버"
          value={`${activeParticipantCount}명`}
          caption="닉네임 기준"
        />
        <Metric
          icon={<CalendarCheck size={19} />}
          label="내가 찍은 날짜"
          value={`${ownAvailabilityCount}일`}
          caption={formatMonthLabel(month)}
        />
        <Metric
          icon={<CalendarPlus size={19} />}
          label="모임 기록"
          value={`${group.meetups.length}개`}
          caption="캘린더에 표시"
        />
      </section>
      <section className="mobile-compact-summary" aria-label="일정 요약">
        <span>입장 {activeParticipantCount}명</span>
        <span>내 선택 {ownAvailabilityCount}일</span>
        <span>기록 {group.meetups.length}개</span>
      </section>

      <section className="schedule-layout">
        <div className="panel calendar-panel">
          <div className="panel-header">
            <MonthNavigator month={month} onChangeMonth={onChangeMonth} onMoveMonth={onMoveMonth} />
            <label className={`drag-select-toggle ${dragSelectMode ? 'is-active' : ''}`} title="드래그 선택">
              <input
                type="checkbox"
                checked={dragSelectMode}
                onChange={(event) => setDragSelectMode(event.currentTarget.checked)}
                aria-label="드래그 선택 모드"
              />
              <MousePointer2 size={15} aria-hidden="true" />
              <span className="drag-select-toggle-text">드래그 선택</span>
              <span className="drag-select-toggle-short" aria-hidden="true">
                선택
              </span>
            </label>
          </div>
          <BestDateSummary
            recommendations={recommendedDates}
            onFocusDate={setFocusedDate}
          />
          <div className="calendar-weekdays" aria-hidden="true">
            {['일', '월', '화', '수', '목', '금', '토'].map((weekday) => (
              <span key={weekday} className={weekdayToneClass(weekday)}>
                {weekday}
              </span>
            ))}
          </div>
          <div
            className={`availability-calendar ${dragSelectMode ? 'drag-select-enabled' : ''}`}
            onPointerMove={moveAvailabilityDrag}
          >
            {calendarCells.map((cell) => {
              const availableMembers = availableParticipantsForDate(group, cell.date)
              const checked = previewSelected(cell.date)
              const specialDays = specialDaysForDate(group.specialDays, cell.date)
              const meetups = meetupsForDate(group.meetups, cell.date)
              const isTopRecommendation = topRecommendationDates.has(cell.date)
              return (
                <button
                  type="button"
                  key={cell.date}
                  data-calendar-date={cell.date}
                  className={calendarDayClass(cell, checked, isTopRecommendation)}
                  onClick={() => clickCalendarDay(cell.date)}
                  onPointerDown={(event) => startAvailabilityDrag(event, cell.date, checked)}
                  title={dateTitle(cell, specialDays, meetups)}
                >
                  <strong>{cell.day}</strong>
                  <DateNotes holidayName={cell.holidayName} specialDays={specialDays} meetups={meetups} />
                  {availableMembers.length > 0 && <span className="calendar-availability-label">{availableMembers.length}명 가능</span>}
                  <CalendarDayMobileSummary
                    specialDays={specialDays}
                    meetups={meetups}
                    availableMembers={availableMembers}
                  />
                  {availableMembers.length > 0 && (
                    <div className="calendar-names">
                      {availableMembers.map((member) => (
                        <b key={member.id} title={member.nickname}>
                          <i style={{ background: member.color }} aria-hidden="true" />
                          {member.nickname}
                        </b>
                      ))}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
          {focusedCell && (
            <MobileDateDetail
              cell={focusedCell}
              availableMembers={focusedAvailableMembers}
              specialDays={focusedSpecialDays}
              meetups={focusedMeetups}
            />
          )}
        </div>

        <details className="panel side-panel mobile-collapsible" open={mobileSectionOpen}>
          <summary>
            <span>멤버별 현황</span>
            <small>{submittedParticipantCount}/{stats.length}명 제출</small>
          </summary>
          <div className="panel-header compact mobile-collapsible-heading">
            <div>
              <h3>멤버별 현황</h3>
              <span>
                {formatMonthLabel(month)} · {submittedParticipantCount}/{stats.length}명 제출
              </span>
            </div>
          </div>
          <div className="participant-list">
            {stats.map(({ participant: member, count }) => {
              const isSelf = member.id === participant.id
              return (
                <article
                  key={member.id}
                  className={`participant-status-card${isSelf ? ' is-self' : ''}`}
                  aria-label={isSelf ? `${member.nickname}, 본인` : member.nickname}
                >
                  <div className="participant-status-summary">
                    <span className="participant-status-name" title={member.nickname}>
                      <i style={{ background: member.color }} aria-hidden="true" />
                      <strong>{member.nickname}</strong>
                    </span>
                    <div className="participant-status-actions">
                      <b>{count}일</b>
                      {savedMemberNoteId === member.id && <em className="member-note-saved">저장됨</em>}
                      <details
                        className="member-note-menu"
                        open={openMemberNoteId === member.id}
                        onToggle={(event) => setOpenMemberNoteId(event.currentTarget.open ? member.id : null)}
                      >
                        <summary
                          aria-label={`${member.nickname} 메모`}
                          aria-expanded={openMemberNoteId === member.id}
                          className={memberNoteMap.get(member.id)?.note ? 'has-note' : undefined}
                          title={`${member.nickname} 메모`}
                        >
                          <StickyNote size={15} />
                        </summary>
                        <div className="member-note-popover" role="dialog" aria-label={`${member.nickname} 메모`}>
                          <div className="member-note-popover-title">
                            <strong>{member.nickname}</strong>
                            <small>나만 보는 메모</small>
                          </div>
                          <textarea
                            value={memberNoteDrafts[member.id] ?? memberNoteMap.get(member.id)?.note ?? ''}
                            maxLength={500}
                            placeholder="나만 보는 메모"
                            onBlur={() => onSaveMemberNote(member.id)}
                            onChange={(event) => onChangeMemberNoteDraft(member.id, event.currentTarget.value)}
                          />
                          <div className="member-note-popover-actions">
                            <span>{(memberNoteDrafts[member.id] ?? memberNoteMap.get(member.id)?.note ?? '').length}/500</span>
                            <button type="button" onClick={() => saveMemberNoteAndClose(member.id)}>
                              저장
                            </button>
                          </div>
                        </div>
                      </details>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
          <MonthlyDateNotes calendarCells={calendarCells} specialDays={group.specialDays} meetups={group.meetups} />
        </details>
      </section>

      {canManageLedger && (showSpecialDayTools || showMeetupTools) && (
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
                      className={`record-add-toggle icon-action${openRecordAddRow === 'specialDay' ? ' is-active' : ''}`}
                      aria-label="특별한 날 추가"
                      title="특별한 날 추가"
                      onClick={() => setOpenRecordAddRow((current) => (current === 'specialDay' ? null : 'specialDay'))}
                    >
                      <CalendarPlus size={16} />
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
                      className={`record-add-toggle icon-action${openRecordAddRow === 'meetup' ? ' is-active' : ''}`}
                      aria-label="모임 기록 추가"
                      title="모임 기록 추가"
                      onClick={() => setOpenRecordAddRow((current) => (current === 'meetup' ? null : 'meetup'))}
                    >
                      <CalendarPlus size={16} />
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
      )}
    </div>
  )
}

export default ScheduleView
