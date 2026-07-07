export type SpecialDayDraft = {
  date: string
  title: string
  place: string
  memo: string
  repeatsYearly: boolean
}

export type MobileScheduleTool = 'specialDays' | 'meetups' | null
