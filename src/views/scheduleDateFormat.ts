export function formatKoreanMonthDay(date: string, weekday: number) {
  const [, month, day] = date.split('-')
  return `${Number(month)}월 ${Number(day)}일 (${['일', '월', '화', '수', '목', '금', '토'][weekday]})`
}
