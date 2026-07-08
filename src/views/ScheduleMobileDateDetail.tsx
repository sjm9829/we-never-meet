import type { CalendarCell } from '../lib/calendarUtils'
import type { MeetupRecord, Participant, SpecialDay } from '../groupTypes'
import { formatKoreanMonthDay } from './scheduleDateFormat'

export function MobileDateDetail({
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
