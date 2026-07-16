import type { MeetupRecord, SpecialDay } from '../groupTypes'
import { getKoreanHoliday } from './holidays'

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

export function calendarDayClass(cell: CalendarCell, selected: boolean, isTopRecommendation: boolean, isToday = false) {
  return [
    'calendar-day',
    selected ? 'selected' : '',
    cell.isCurrentMonth ? '' : 'outside-month',
    cell.holidayName || cell.weekday === 0 ? 'holiday' : '',
    cell.weekday === 6 ? 'saturday' : '',
    isTopRecommendation ? 'is-top-recommendation' : '',
    isToday ? 'today' : '',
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

export function formatKoreanMonthDay(date: string, weekday: number) {
  const [, month, day] = date.split('-')
  const weekdayNames = ['일', '월', '화', '수', '목', '금', '토']
  return `${Number(month)}월 ${Number(day)}일 (${weekdayNames[weekday]}요일)`
}

export function buildCalendarCells(month: string): CalendarCell[] {
  const [year, monthValue] = month.split('-').map(Number)
  const firstDate = new Date(year, monthValue - 1, 1)
  const lastDate = new Date(year, monthValue, 0)
  const startDate = new Date(firstDate)
  startDate.setDate(firstDate.getDate() - firstDate.getDay())
  const endDate = new Date(lastDate)
  endDate.setDate(lastDate.getDate() + (6 - lastDate.getDay()))

  const cells: CalendarCell[] = []
  for (const cursor = new Date(startDate); cursor <= endDate; cursor.setDate(cursor.getDate() + 1)) {
    const date = formatDateKey(cursor)
    cells.push({
      date,
      day: cursor.getDate(),
      weekday: cursor.getDay(),
      isCurrentMonth: cursor.getMonth() === monthValue - 1,
      holidayName: getKoreanHoliday(date),
    })
  }

  return cells
}

export function shiftMonth(month: string, offset: number) {
  const [year, monthValue] = month.split('-').map(Number)
  const next = new Date(year, monthValue - 1 + offset, 1)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}

export function monthsBetween(startMonth: string, endMonth: string) {
  if (!isMonth(startMonth) || !isMonth(endMonth)) return []
  const [startYear, startMonthValue] = startMonth.split('-').map(Number)
  const [endYear, endMonthValue] = endMonth.split('-').map(Number)
  const startIndex = startYear * 12 + startMonthValue
  const endIndex = endYear * 12 + endMonthValue
  if (startIndex > endIndex || endIndex - startIndex > 36) return []

  return Array.from({ length: endIndex - startIndex + 1 }, (_, index) => shiftMonth(startMonth, index))
}

function formatDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function currentMonth() {
  return today().slice(0, 7)
}

export function isMonth(value: string) {
  return /^\d{4}-\d{2}$/.test(value)
}

export function today() {
  return new Date().toISOString().slice(0, 10)
}
