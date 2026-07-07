import { isRemotePersistenceEnabled } from './groupPersistence'
import { getKoreanHoliday } from './holidays'
import type { CalendarCell } from './calendarUtils'
import type { GroupState, LedgerTab, MemberDueTarget, Participant, Role, SessionState, View } from './groupTypes'
import { isActiveParticipant, today } from './views/viewUtils'

export type SyncStatus = 'local' | 'loading' | 'synced' | 'syncing' | 'error'

export type ParsedGroupRoute = {
  shareId: string
  mode?: string
  view?: View
  tab?: LedgerTab
  seed?: string
}

export const storageKey = 'muhan-refill-pot-local-v1'
export const groupsStorageKey = 'we-never-meet-groups-v1'
export const sessionKey = 'muhan-refill-pot-session-v1'
export const groupSessionPrefix = 'we-never-meet-session-v1:'
export const ownerAccessNoticePrefix = 'we-never-meet-owner-access-notice-v1:'
const publicBaseUrl = 'https://wnm.jmlab.dev'
export const disconnectedSyncFallbackMs = 5000
export const assetRefreshToken = '202606061430'
export const krw = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
})

export const palette = ['#a9c7e8', '#e94b4b', '#e8b6d9', '#8fd39a', '#f3df8e', '#d8b4fe', '#80cbc4']

export function newId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function createGroup(
  name: string,
  month: string,
  firstParticipant: Participant | undefined,
  draftAvailability: string[],
): GroupState {
  return {
    ...defaultGroup(),
    name,
    shareId: `room-${tokenPart(12)}`,
    ownerKey: `owner-${tokenPart(16)}`,
    ownerParticipantId: firstParticipant?.id ?? '',
    memberKey: `member-${tokenPart(16)}`,
    treasurerKey: `treasurer-${tokenPart(16)}`,
    treasurerParticipantId: undefined,
    settings: {
      canTreasurerCopyMemberLink: true,
      canMembersCopyMemberLink: false,
    },
    month,
    participants: firstParticipant ? [firstParticipant] : [],
    availability: firstParticipant
      ? draftAvailability.map((date) => ({
          id: newId(),
          participantId: firstParticipant.id,
          date,
        }))
      : [],
    meetups: [],
    dues: [],
    incomes: [],
    dueTargets: [],
    expenses: [],
    blockedNicknameKeys: [],
    specialDays: [],
  }
}

export function defaultGroup(): GroupState {
  const participants: Participant[] = [
    { id: 'p-a', nickname: '멤버 A', color: '#a9c7e8' },
    { id: 'p-b', nickname: '멤버 B', color: '#8fd39a' },
    { id: 'p-c', nickname: '멤버 C', color: '#e94b4b' },
  ]
  return {
    name: '샘플 모임',
    shareId: 'sample-group',
    ownerKey: 'moimjang',
    ownerParticipantId: participants[0].id,
    memberKey: 'member',
    treasurerKey: 'chongmu',
    treasurerParticipantId: undefined,
    settings: {
      canTreasurerCopyMemberLink: true,
      canMembersCopyMemberLink: true,
    },
    month: currentMonth(),
    participants,
    blockedNicknameKeys: [],
    availability: [
      { id: 'a-1', participantId: 'p-a', date: '2026-06-12' },
      { id: 'a-2', participantId: 'p-b', date: '2026-06-12' },
      { id: 'a-3', participantId: 'p-c', date: '2026-06-13' },
      { id: 'a-4', participantId: 'p-a', date: '2026-06-14' },
    ],
    meetups: [
      {
        id: 'm-1',
        title: '여름 모임',
        date: '2026-06-12',
        place: '장소 미정',
        memo: '날짜 먼저 맞추기',
      },
    ],
    dues: [
      { id: 'd-1', participantId: 'p-a', amount: 10000, date: '2026-06-01', memo: '6월 회비' },
      { id: 'd-2', participantId: 'p-b', amount: 10000, date: '2026-06-01', memo: '6월 회비' },
    ],
    incomes: [{ id: 'i-1', amount: 320, date: '2026-06-03', memo: '통장 이자' }],
    dueTargets: [
      { participantId: 'p-a', monthlyAmount: 10000 },
      { participantId: 'p-b', monthlyAmount: 10000 },
      { participantId: 'p-c', monthlyAmount: 10000 },
    ],
    expenses: [
      { id: 'e-1', payerName: '멤버 A', amount: 18000, date: '2026-06-02', category: '예약금', memo: '후보 장소 예약금', meetupId: 'm-1' },
    ],
    specialDays: [{ id: 's-1', date: '2026-06-18', title: '샘플 기념일', place: '샘플 장소', memo: '샘플 메모', repeatsYearly: true }],
  }
}

export function loadInitialGroup(): GroupState {
  const route = parseGroupRoute()
  const seedGroup = route?.seed ? decodeSeedGroup(route.seed) : undefined
  if (seedGroup && route?.shareId === seedGroup.shareId) {
    saveGroup(seedGroup)
    return seedGroup
  }

  if (route?.shareId) {
    const routeGroup = loadGroups()[route.shareId]
    if (routeGroup) return withDefaultGroupFields(routeGroup)
  }

  return loadGroup()
}

export function loadGroup(): GroupState {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) {
      const groups = loadGroups()
      return groups[defaultGroup().shareId] ?? defaultGroup()
    }
    return withDefaultGroupFields(JSON.parse(raw) as Partial<GroupState>)
  } catch {
    return defaultGroup()
  }
}

export function withDefaultGroupFields(group: Partial<GroupState>): GroupState {
  const base = defaultGroup()
  const merged = {
    ...base,
    ...group,
    ownerKey: group.ownerKey ?? group.treasurerKey ?? base.ownerKey,
    ownerParticipantId: group.ownerParticipantId ?? group.participants?.[0]?.id ?? base.ownerParticipantId,
    treasurerParticipantId:
      typeof group.treasurerParticipantId === 'string' &&
      group.participants?.some((participant) => participant.id === group.treasurerParticipantId && isActiveParticipant(participant))
        ? group.treasurerParticipantId
        : undefined,
    settings: {
      ...base.settings,
      ...group.settings,
    },
    blockedNicknameKeys: group.blockedNicknameKeys ?? [],
    incomes: Array.isArray(group.incomes) ? group.incomes : [],
    dueTargets: normalizeDueTargets(group.dueTargets, group.participants ?? []),
  }
  return shouldResetExampleGroup(merged) ? defaultGroup() : merged
}

export function loadGroups(): Record<string, GroupState> {
  try {
    const raw = window.localStorage.getItem(groupsStorageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Partial<GroupState>>
    return Object.fromEntries(
      Object.entries(parsed).map(([shareId, group]) => [shareId, withDefaultGroupFields(group)]),
    )
  } catch {
    return {}
  }
}

function shouldResetExampleGroup(group: Partial<GroupState>) {
  if (group.shareId !== 'sample-group') return false

  const hasNonGenericNickname = group.participants?.some((participant) => {
    if (!participant.nickname) return false
    return !/^멤버 [A-Z]$/.test(participant.nickname)
  })
  const hasBirthdayExample = group.specialDays?.some((specialDay) => specialDay.title.includes('생일'))

  return Boolean(hasNonGenericNickname || hasBirthdayExample)
}

export function saveGroup(group: GroupState) {
  const groups = { ...loadGroups(), [group.shareId]: group }
  window.localStorage.setItem(groupsStorageKey, JSON.stringify(groups))
  window.localStorage.setItem(storageKey, JSON.stringify(group))
}

export function ownerAccessNoticeKey(group: GroupState) {
  return `${ownerAccessNoticePrefix}${group.shareId}:${group.ownerKey}`
}

export function hasSeenOwnerAccessNotice(group: GroupState) {
  return window.localStorage.getItem(ownerAccessNoticeKey(group)) === 'seen'
}

export function markOwnerAccessNoticeSeen(group: GroupState) {
  window.localStorage.setItem(ownerAccessNoticeKey(group), 'seen')
}

export function routeFromHash(group: GroupState): SessionState {
  const route = parseGroupRoute()
  const shareId = route?.shareId
  const sessionShareId = shareId ?? group.shareId
  const saved = loadSession(sessionShareId)
  const mode = route?.mode
  const view = route?.view
  const tab = route?.tab
  const role: Role = mode === group.ownerKey ? 'owner' : mode === group.treasurerKey ? 'treasurer' : 'member'
  const nextView = view === 'manage' && role !== 'owner' ? 'schedule' : (view ?? 'schedule')
  const savedMatchesGroup = saved?.shareId === group.shareId
  return {
    shareId: shareId ?? group.shareId,
    role,
    participantId: savedMatchesGroup ? saved.participantId : undefined,
    view: nextView,
    ledgerTab: tab ?? 'dues',
    selectedMonth: currentMonth(),
  }
}

function loadSession(shareId: string): SessionState | null
function loadSession(shareId?: string): SessionState | null {
  const scoped = shareId ? readSession(`${groupSessionPrefix}${shareId}`) : null
  return scoped ?? readSession(sessionKey)
}

function readSession(key: string): SessionState | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as SessionState) : null
  } catch {
    return null
  }
}

export function saveSession(session: SessionState) {
  window.localStorage.setItem(sessionKey, JSON.stringify(session))
  window.localStorage.setItem(`${groupSessionPrefix}${session.shareId}`, JSON.stringify(session))
}

export function routeToHash(group: GroupState, session: SessionState) {
  const mode =
    session.role === 'owner' ? `/${group.ownerKey}` : session.role === 'treasurer' ? `/${group.treasurerKey}` : `/${group.memberKey}`
  const view = session.view === 'ledger' ? `/ledger/${session.ledgerTab}` : session.view === 'manage' ? '/manage' : '/schedule'
  return `#g/${group.shareId}${mode}${view}`
}

export function isGroupRoute(group: GroupState) {
  return parseGroupRoute()?.shareId === group.shareId
}

export function isInviteRoute() {
  return window.location.hash.startsWith('#g/')
}

export function buildGroupUrl(group: GroupState, role: Role) {
  const mode = role === 'owner' ? `/${group.ownerKey}` : role === 'treasurer' ? `/${group.treasurerKey}` : `/${group.memberKey}`
  const seed = isRemotePersistenceEnabled() ? '' : `?seed=${encodeGroupSeed(group)}`
  return `${publicBaseUrl}/#g/${group.shareId}${mode}/schedule${seed}`
}

export function parseGroupRoute(): ParsedGroupRoute | null {
  const hash = window.location.hash
  const [path, query = ''] = hash.split('?')
  const [, routePath] = path.match(/^#g\/(.+)/) ?? []
  if (!routePath) return null

  const [shareId, ...rest] = routePath.split('/').filter(Boolean)
  if (!shareId) return null
  const first = rest[0]
  const hasMode = Boolean(first && first !== 'schedule' && first !== 'ledger')
  const mode = hasMode ? first : undefined
  const viewValue = hasMode ? rest[1] : first
  const tabValue = hasMode ? rest[2] : rest[1]
  const view: View = viewValue === 'ledger' ? 'ledger' : viewValue === 'manage' ? 'manage' : 'schedule'
  const tab: LedgerTab = tabValue === 'expenses' || tabValue === 'records' ? tabValue : 'dues'

  return {
    shareId,
    mode,
    view,
    tab,
    seed: new URLSearchParams(query).get('seed') ?? undefined,
  }
}

export function routeAccessKey(route: ParsedGroupRoute) {
  return route.mode ?? route.shareId
}

export function tokenPart(length: number) {
  return newId().replace(/-/g, '').slice(0, length)
}

export function syncStatusLabel(status: SyncStatus) {
  if (status === 'loading') return '불러오는 중'
  if (status === 'syncing') return '저장 중'
  if (status === 'synced') return '저장됨'
  if (status === 'error') return '저장 확인 필요'
  return '임시 저장'
}

export function roleLabel(role: Role) {
  if (role === 'owner') return '모임장'
  if (role === 'treasurer') return '총무'
  return '멤버'
}

export function copiedLabel(label: string) {
  if (label === 'groupCode') return '모임 코드'
  if (label === 'owner') return '모임장 링크'
  if (label === 'treasurer') return '총무 권한'
  return '멤버 링크'
}
export function normalizeDueTargetAmount(value: unknown) {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount < 0) return 0
  return Math.round(amount)
}

function normalizeDueTargets(targets: MemberDueTarget[] | undefined, participants: Participant[]) {
  const participantIds = new Set(participants.map((participant) => participant.id))
  const seen = new Set<string>()
  return (Array.isArray(targets) ? targets : []).flatMap((target) => {
    if (!participantIds.has(target.participantId) || seen.has(target.participantId)) return []
    seen.add(target.participantId)
    const monthlyAmount = normalizeDueTargetAmount(target.monthlyAmount)
    return monthlyAmount > 0 ? [{ participantId: target.participantId, monthlyAmount }] : []
  })
}

function encodeGroupSeed(group: GroupState) {
  return encodeURIComponent(JSON.stringify(group))
}

function decodeSeedGroup(seed: string): GroupState | undefined {
  try {
    const parsed = JSON.parse(decodeURIComponent(seed)) as Partial<GroupState>
    if (!parsed.shareId || !parsed.name) return undefined
    return withDefaultGroupFields(parsed)
  } catch {
    return undefined
  }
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
