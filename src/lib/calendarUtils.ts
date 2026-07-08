import type { MeetupRecord, SpecialDay } from '../groupTypes'

export type CalendarCell = {
  date: string
  day: number
  weekday: number
  isCurrentMonth: boolean
  holidayName?: string
}

export function meetupLabel(meetup?: MeetupRecord) {
  if (!meetup) return ''
  const date = meetup.date ?? '날짜 미정'
  return `${meetup.title} · ${date}`
}

export function specialDaysForDate(specialDays: SpecialDay[], date: string) {
  const monthDay = date.slice(5)
  return specialDays.filter((specialDay) => {
    if (specialDay.date === date) return true
    return specialDay.repeatsYearly && specialDay.date.slice(5) === monthDay
  })
}

export function meetupsForDate(meetups: MeetupRecord[], date: string) {
  return meetups.filter((meetup) => meetup.date === date)
}

function formatSpecialDayDate(specialDay: SpecialDay) {
  if (!specialDay.repeatsYearly) return specialDay.date
  const [, month, day] = specialDay.date.split('-')
  return `매년 ${Number(month)}월 ${Number(day)}일`
}

export function formatSpecialDaySummary(specialDay: SpecialDay) {
  const parts = [formatSpecialDayDate(specialDay)]
  if (specialDay.place?.trim()) parts.push(specialDay.place.trim())
  if (specialDay.memo?.trim()) parts.push(specialDay.memo.trim())
  return parts.join(' · ')
}

export function calendarDayClass(cell: CalendarCell, selected: boolean, isTopRecommendation: boolean) {
  return [
    'calendar-day',
    selected ? 'selected' : '',
    cell.isCurrentMonth ? '' : 'outside-month',
    cell.holidayName || cell.weekday === 0 ? 'holiday' : '',
    cell.weekday === 6 ? 'saturday' : '',
    isTopRecommendation ? 'is-top-recommendation' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export function weekdayToneClass(weekday: string) {
  if (weekday === '일') return 'holiday'
  if (weekday === '토') return 'saturday'
  return undefined
}

export function formatMonthLabel(month: string) {
  const [year, monthValue] = month.split('-').map(Number)
  return `${year}년 ${monthValue}월`
}

export function formatShortDate(date: string) {
  const [, month, day] = date.split('-')
  return `${Number(month)}/${Number(day)}`
}
