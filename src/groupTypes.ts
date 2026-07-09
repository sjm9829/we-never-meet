export type View = 'schedule' | 'ledger' | 'manage'
export type LedgerTab = 'dues' | 'expenses' | 'records'
export type Role = 'member' | 'treasurer' | 'owner'

export type Participant = {
  id: string
  nickname: string
  color: string
  leftAt?: string
  removalType?: 'left' | 'removed'
}

export type GroupSettings = {
  canTreasurerCopyMemberLink: boolean
  canMembersCopyMemberLink: boolean
}

export type PaymentGuide = {
  bankName: string
  accountNumber: string
  accountHolder: string
  memo: string
}

export type MemberNote = {
  subjectParticipantId: string
  note: string
  updatedAt: string
}

export type Availability = {
  id: string
  participantId: string
  date: string
}

export type MeetupRecord = {
  id: string
  title: string
  date?: string
  place: string
  memo: string
}

export type LedgerEntry = {
  id: string
  participantId: string
  amount: number
  date: string
  memo: string
}

export type IncomeEntry = {
  id: string
  amount: number
  date: string
  memo: string
}

export type MemberDueTarget = {
  participantId: string
  monthlyAmount: number
}

export type ExpenseEntry = {
  id: string
  payerName: string
  amount: number
  date: string
  category: string
  memo: string
  meetupId?: string
  splitParticipantIds?: string[]
}

export type SpecialDay = {
  id: string
  date: string
  title: string
  place?: string
  memo?: string
  repeatsYearly?: boolean
}

export type GroupState = {
  name: string
  shareId: string
  ownerKey: string
  ownerParticipantId: string
  memberKey: string
  treasurerKey: string
  treasurerParticipantId?: string
  settings: GroupSettings
  paymentGuide: PaymentGuide
  month: string
  participants: Participant[]
  blockedNicknameKeys: string[]
  availability: Availability[]
  meetups: MeetupRecord[]
  dues: LedgerEntry[]
  incomes: IncomeEntry[]
  dueTargets: MemberDueTarget[]
  expenses: ExpenseEntry[]
  specialDays: SpecialDay[]
}

export type SessionState = {
  shareId: string
  role: Role
  participantId?: string
  view: View
  ledgerTab: LedgerTab
  selectedMonth?: string
}
