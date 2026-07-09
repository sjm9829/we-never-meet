import type { MeetupRecord, Participant, SpecialDay } from '../groupTypes'
import { formatKoreanMonthDay } from '../lib/calendarUtils'

export type DateRecommendation = {
  date: string
  weekday: number
  availableMembers: Participant[]
  isAllAvailable: boolean
  isPreferredDay: boolean
}

export function BestDateSummary({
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
              ) : recommendation.isPreferredDay ? (
                <em>{recommendation.isAllAvailable ? '전원 가능 · 선호일' : `${recommendation.availableMembers.length}명 · 선호일`}</em>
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

export function CalendarDayMobileSummary({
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
