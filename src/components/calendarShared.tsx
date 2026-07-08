import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { MeetupRecord, SpecialDay } from '../groupTypes'
import type { CalendarCell } from '../lib/calendarUtils'
import {
  formatMonthLabel,
  formatShortDate,
  formatSpecialDaySummary,
  meetupLabel,
  meetupsForDate,
  specialDaysForDate,
} from '../lib/calendarUtils'

export function DateNotes({
  holidayName,
  specialDays,
  meetups,
}: {
  holidayName?: string
  specialDays: SpecialDay[]
  meetups: MeetupRecord[]
}) {
  if (!holidayName && specialDays.length === 0 && meetups.length === 0) return null

  return (
    <div className="date-notes" aria-label="날짜 메모">
      {holidayName && <em className="date-note holiday-note">{holidayName}</em>}
      {specialDays.map((specialDay) => (
        <em key={specialDay.id} className="date-note special-note" title={formatSpecialDaySummary(specialDay)}>
          {specialDay.title}
        </em>
      ))}
      {meetups.map((meetup) => (
        <em key={meetup.id} className="date-note meetup-note" title={meetupLabel(meetup)}>
          {meetup.title}
        </em>
      ))}
    </div>
  )
}

export function MonthlyDateNotes({
  calendarCells,
  specialDays,
  meetups,
}: {
  calendarCells: CalendarCell[]
  specialDays: SpecialDay[]
  meetups: MeetupRecord[]
}) {
  const notes = calendarCells
    .filter((cell) => cell.isCurrentMonth)
    .flatMap((cell) => [
      ...(cell.holidayName ? [{ date: cell.date, title: cell.holidayName, tone: 'holiday' as const }] : []),
      ...specialDaysForDate(specialDays, cell.date).map((specialDay) => ({
        date: cell.date,
        title: specialDay.title,
        tone: 'special' as const,
      })),
      ...meetupsForDate(meetups, cell.date).map((meetup) => ({
        date: cell.date,
        title: meetup.title,
        tone: 'meetup' as const,
      })),
    ])

  if (notes.length === 0) return null

  return (
    <div className="monthly-note-list">
      <h4>날짜 메모</h4>
      {notes.map((note) => (
        <div key={`${note.date}-${note.title}`} className={`monthly-note ${note.tone}`}>
          <span>{formatShortDate(note.date)}</span>
          <strong>{note.title}</strong>
        </div>
      ))}
    </div>
  )
}

export function MonthNavigator({
  month,
  onMoveMonth,
}: {
  month: string
  onChangeMonth: (month: string) => void
  onMoveMonth: (offset: number) => void
}) {
  return (
    <div className="month-navigator">
      <button type="button" className="month-step" onClick={() => onMoveMonth(-1)} aria-label="이전 달">
        <ChevronLeft size={18} />
      </button>
      <span className="month-label" aria-live="polite">
        {formatMonthLabel(month)}
      </span>
      <button type="button" className="month-step" onClick={() => onMoveMonth(1)} aria-label="다음 달">
        <ChevronRight size={18} />
      </button>
    </div>
  )
}
