import type { IncomeEntry, LedgerEntry } from '../groupTypes'

export type HomeDraft = {
  month: string
  nickname: string
  password: string
  availability: string[]
}

export type OwnerLoginDraft = {
  groupCode: string
  nickname: string
  password: string
}

export type SpecialDayDraft = {
  date: string
  title: string
  place: string
  memo: string
  repeatsYearly: boolean
}

export type MobileScheduleTool = 'specialDays' | 'meetups' | null

export type IncomeLedgerRow =
  | { type: 'due'; entry: LedgerEntry; order: number; balanceAfter: number }
  | { type: 'income'; entry: IncomeEntry; order: number; balanceAfter: number }
