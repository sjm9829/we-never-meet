import {
  CalendarCheck,
  ClipboardList,
  Copy,
  Crown,
  DoorOpen,
  House,
  LogOut,
  PiggyBank,
  Settings,
  ShieldAlert,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import './App.css'
import {
  accessKeyFor,
  enterRemoteParticipant,
  isRemotePersistenceEnabled,
  leaveRemoteGroup,
  loadRemoteMemberNotes,
  loadRemoteGroup,
  loginRemoteOwner,
  participantPasswordErrorLabel,
  rotateRemoteOwnerLink,
  resetRemoteParticipantPassword,
  saveRemoteMemberNote,
  saveRemoteGroup,
  subscribeRemoteGroup,
  transferRemoteOwner,
} from './groupPersistence'
import { normalizeExpenseSplitParticipantIds } from './ledgerUtils'
import {
  assetRefreshToken,
  buildCalendarCells,
  buildGroupUrl,
  copiedLabel,
  createGroup,
  currentMonth,
  defaultGroup,
  disconnectedSyncFallbackMs,
  groupSessionPrefix,
  groupsStorageKey,
  hasSeenOwnerAccessNotice,
  isGroupRoute,
  isInviteRoute,
  isMonth,
  krw,
  loadGroup,
  loadGroups,
  loadInitialGroup,
  markOwnerAccessNoticeSeen,
  monthsBetween,
  newId,
  normalizeDueTargetAmount,
  ownerAccessNoticeKey,
  ownerAccessNoticePrefix,
  palette,
  parseGroupRoute,
  roleLabel,
  routeAccessKey,
  routeFromHash,
  routeToHash,
  saveGroup,
  saveSession,
  sessionKey,
  shiftMonth,
  storageKey,
  tokenPart,
  withDefaultGroupFields,
  type SyncStatus,
} from './appState'
import type {
  ExpenseEntry,
  GroupState,
  LedgerTab,
  MemberNote,
  MeetupRecord,
  Participant,
  SessionState,
  View,
} from './groupTypes'
import HomeScreen, { type HomeDraft, type OwnerLoginDraft } from './views/HomeScreen'
import ScheduleView, { type MobileScheduleTool, type SpecialDayDraft } from './views/ScheduleView'
import ManageView from './views/ManageView'
import LedgerView from './views/LedgerView'
import { useHashRouteVersion } from './hooks/useHashRouteVersion'
import {
  activeTreasurerParticipant,
  groupCodeLabel,
  isActiveParticipant,
  normalizeNickname,
  today,
} from './views/viewUtils'
import { MobileHeaderMenu } from './components/MobileHeaderMenu'
import { SyncPill } from './components/SyncPill'

type PendingConfirmation = {
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
}

function App() {
  void assetRefreshToken
  const [group, setGroup] = useState(loadInitialGroup)
  const initialGroupRef = useRef(group)
  const saveSequenceRef = useRef(0)
  const { routeVersion, bumpRouteVersion } = useHashRouteVersion()
  const [session, setSession] = useState<SessionState>(() => routeFromHash(group))
  const [selectedMonth, setSelectedMonth] = useState(() => session.selectedMonth ?? group.month)
  const [copied, setCopied] = useState<string | null>(null)
  const [entryError, setEntryError] = useState<string | null>(null)
  const [linkMenuOpen, setLinkMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileScheduleTool, setMobileScheduleTool] = useState<MobileScheduleTool>(null)
  const [leaveHomeConfirmOpen, setLeaveHomeConfirmOpen] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isRemotePersistenceEnabled() ? 'loading' : 'local',
  )
  const [memberNotes, setMemberNotes] = useState<MemberNote[]>([])
  const [memberNoteDrafts, setMemberNoteDrafts] = useState<Record<string, string>>({})
  const [groupNameDraft, setGroupNameDraft] = useState(group.name)
  const [specialDayDraft, setSpecialDayDraft] = useState<SpecialDayDraft>({
    date: '',
    title: '',
    place: '',
    memo: '',
    repeatsYearly: true,
  })
  const [homeDraft, setHomeDraft] = useState<HomeDraft>({
    month: currentMonth(),
    nickname: '',
    password: '',
    availability: [],
  })
  const [ownerLoginDraft, setOwnerLoginDraft] = useState<OwnerLoginDraft>({
    groupCode: '',
    nickname: '',
    password: '',
  })
  const [profileError, setProfileError] = useState<string | null>(null)
  const [leavePassword, setLeavePassword] = useState('')
  const [leaveError, setLeaveError] = useState<string | null>(null)
  const [ownerLoginError, setOwnerLoginError] = useState<string | null>(null)
  const [dismissedOwnerAccessNoticeKey, setDismissedOwnerAccessNoticeKey] = useState<string | null>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null)
  const isSyncLoading = syncStatus === 'loading'

  const activeParticipants = useMemo(() => group.participants.filter(isActiveParticipant), [group.participants])
  const participant = activeParticipants.find((candidate) => candidate.id === session.participantId)
  const participantId = participant?.id
  const memberUrl = buildGroupUrl(group, 'member')
  const ownerUrl = buildGroupUrl(group, 'owner')
  const sessionRole = session.role
  const sessionView = session.view
  const sessionLedgerTab = session.ledgerTab
  const isOwner = sessionRole === 'owner'
  const isTreasurer = sessionRole === 'treasurer'
  const treasurerParticipant = activeTreasurerParticipant(group)
  const isAssignedTreasurer = Boolean(participant && participant.id === treasurerParticipant?.id)
  const displayRoleLabel = isOwner ? '모임장' : isTreasurer || isAssignedTreasurer ? '총무' : '멤버'
  const currentOwnerAccessNoticeKey =
    isOwner && participant && isGroupRoute(group) ? ownerAccessNoticeKey(group) : null
  const ownerAccessNoticeOpen = Boolean(
    currentOwnerAccessNoticeKey &&
      dismissedOwnerAccessNoticeKey !== currentOwnerAccessNoticeKey &&
      !hasSeenOwnerAccessNotice(group),
  )
  const canManageLedger = isOwner || isTreasurer || isAssignedTreasurer
  const canCopyMemberLink =
    isOwner ||
    ((isTreasurer || isAssignedTreasurer) && group.settings.canTreasurerCopyMemberLink) ||
    (!(isTreasurer || isAssignedTreasurer) && group.settings.canMembersCopyMemberLink)
  const groupShareId = group.shareId
  const groupOwnerKey = group.ownerKey
  const groupMemberKey = group.memberKey
  const groupTreasurerKey = group.treasurerKey
  const calendarCells = useMemo(() => buildCalendarCells(selectedMonth), [selectedMonth])
  const monthlyAvailability = group.availability.filter((entry) => entry.date.startsWith(selectedMonth))
  const duesTotal = group.dues.reduce((total, entry) => total + entry.amount, 0)
  const incomeTotal = group.incomes.reduce((total, entry) => total + entry.amount, 0)
  const ledgerIncomeTotal = duesTotal + incomeTotal
  const expenseTotal = group.expenses.reduce((total, entry) => total + entry.amount, 0)
  const balance = ledgerIncomeTotal - expenseTotal
  const participantStats = activeParticipants.map((member) => ({
    participant: member,
    count: monthlyAvailability.filter((entry) => entry.participantId === member.id).length,
    dues: group.dues
      .filter((entry) => entry.participantId === member.id)
      .reduce((total, entry) => total + entry.amount, 0),
  }))

  useEffect(() => {
    let cancelled = false
    saveSequenceRef.current += 1
    const route = parseGroupRoute()

    async function loadRemoteRouteGroup() {
      if (!isRemotePersistenceEnabled()) return

      if (!route?.shareId) {
        resetGroupScopedUi()
        setSyncStatus('local')
        return
      }

      try {
        if (route.seed) {
          const initialGroup = initialGroupRef.current
          await saveRemoteGroup(
            initialGroup,
            accessKeyFor(initialGroup, route.mode === initialGroup.ownerKey ? 'owner' : route.mode === initialGroup.treasurerKey ? 'treasurer' : 'member'),
          )
          if (!cancelled) setSyncStatus('synced')
          return
        }

        setSyncStatus('loading')
        const remoteGroup = await loadRemoteGroup(route.shareId, routeAccessKey(route))
        if (cancelled) return
        if (!remoteGroup) {
          setSyncStatus('error')
          return
        }
        const nextGroup = withDefaultGroupFields(remoteGroup)
        const nextSession = routeFromHash(nextGroup)
        saveGroup(nextGroup)
        setGroup(nextGroup)
        setSelectedMonth(nextSession.selectedMonth ?? nextGroup.month)
        setGroupNameDraft(nextGroup.name)
        setSession(nextSession)
        resetGroupScopedUi()
        setSyncStatus('synced')
      } catch (error) {
        console.error(error)
        if (!cancelled) setSyncStatus('error')
      }
    }

    void loadRemoteRouteGroup()

    return () => {
      cancelled = true
    }
  }, [routeVersion])

  useEffect(() => {
    if (!participantId) return
    const route = parseGroupRoute()
    if (!isRemotePersistenceEnabled() || route?.shareId !== groupShareId || isSyncLoading) return

    let cancelled = false
    const accessKey =
      sessionRole === 'owner' ? groupOwnerKey : sessionRole === 'treasurer' ? groupTreasurerKey : groupMemberKey
    let streamConnected = false
    const syncSession = {
      shareId: groupShareId,
      role: sessionRole,
      participantId,
      view: sessionView,
      ledgerTab: sessionLedgerTab,
    }
    const routeStillMatches = () => parseGroupRoute()?.shareId === groupShareId
    const applyRemoteGroup = (remoteGroup: GroupState) => {
      if (cancelled || !routeStillMatches()) return
      const nextGroup = withDefaultGroupFields(remoteGroup)
      saveGroup(nextGroup)
      setGroup(nextGroup)
      setGroupNameDraft(nextGroup.name)
      window.history.replaceState(null, '', routeToHash(nextGroup, syncSession))
      setSyncStatus('synced')
    }

    const unsubscribe = subscribeRemoteGroup(
      groupShareId,
      accessKey,
      participantId,
      applyRemoteGroup,
      (error) => {
        console.error(error)
        if (String(error).includes('invalidated') || String(error).includes('removed')) setSyncStatus('error')
      },
      (connected) => {
        streamConnected = connected
      },
    )

    const fallbackIntervalId = window.setInterval(() => {
      if (streamConnected) return
      if (!routeStillMatches()) return

      void loadRemoteGroup(groupShareId, accessKey)
        .then((remoteGroup) => {
          if (cancelled || !remoteGroup) return
          applyRemoteGroup(remoteGroup)
        })
        .catch((error) => {
          console.error(error)
          if (!cancelled) setSyncStatus('error')
        })
    }, disconnectedSyncFallbackMs)

    return () => {
      cancelled = true
      unsubscribe()
      window.clearInterval(fallbackIntervalId)
    }
  }, [
    groupMemberKey,
    groupOwnerKey,
    groupShareId,
    groupTreasurerKey,
    isSyncLoading,
    participantId,
    sessionLedgerTab,
    sessionRole,
    sessionView,
  ])

  useEffect(() => {
    if (!participantId || !isRemotePersistenceEnabled()) return

    let cancelled = false
    const accessKey =
      sessionRole === 'owner' ? groupOwnerKey : sessionRole === 'treasurer' ? groupTreasurerKey : groupMemberKey
    void loadRemoteMemberNotes(groupShareId, accessKey, participantId)
      .then((notes) => {
        if (cancelled || parseGroupRoute()?.shareId !== groupShareId) return
        setMemberNotes(notes)
        setMemberNoteDrafts(Object.fromEntries(notes.map((note) => [note.subjectParticipantId, note.note])))
      })
      .catch((error) => {
        console.error(error)
      })

    return () => {
      cancelled = true
    }
  }, [groupMemberKey, groupOwnerKey, groupShareId, groupTreasurerKey, participantId, sessionRole])

  function persist(next: GroupState, actorParticipantId?: string) {
    setGroup(next)
    saveGroup(next)
    if (!isRemotePersistenceEnabled()) return

    const saveSequence = saveSequenceRef.current + 1
    saveSequenceRef.current = saveSequence
    setSyncStatus('syncing')
    void saveRemoteGroup(next, accessKeyFor(next, session.role), actorParticipantId ?? participantId)
      .then((savedGroup) => {
        if (saveSequence !== saveSequenceRef.current) return
        const remoteGroup = withDefaultGroupFields(savedGroup)
        saveGroup(remoteGroup)
        setGroup(remoteGroup)
        setGroupNameDraft(remoteGroup.name)
        window.history.replaceState(null, '', routeToHash(remoteGroup, session))
        setSyncStatus('synced')
      })
      .catch((error) => {
        if (saveSequence !== saveSequenceRef.current) return
        console.error(error)
        setSyncStatus('error')
      })
  }

  function updateSession(next: SessionState) {
    setSession(next)
    saveSession(next)
    window.history.replaceState(null, '', routeToHash(group, next))
  }

  function clearGroupSession(shareId: string) {
    window.localStorage.removeItem(`${groupSessionPrefix}${shareId}`)
    window.localStorage.removeItem(sessionKey)
  }

  function clearGroupLocalAccess(shareId: string) {
    clearGroupSession(shareId)
    const groups = loadGroups()
    delete groups[shareId]
    window.localStorage.setItem(groupsStorageKey, JSON.stringify(groups))

    const savedGroup = loadGroup()
    if (savedGroup.shareId === shareId) window.localStorage.removeItem(storageKey)

    const ownerNoticePrefix = `${ownerAccessNoticePrefix}${shareId}:`
    const keysToRemove = Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index)).filter(
      (key): key is string => Boolean(key?.startsWith(ownerNoticePrefix)),
    )
    keysToRemove.forEach((key) => window.localStorage.removeItem(key))
  }

  function resetGroupScopedUi() {
    setEntryError(null)
    setCopied(null)
    setLinkMenuOpen(false)
    setProfileMenuOpen(false)
    setMobileMenuOpen(false)
    setLeaveHomeConfirmOpen(false)
    setMobileScheduleTool(null)
    setProfileError(null)
    setLeavePassword('')
    setLeaveError(null)
    setMemberNotes([])
    setMemberNoteDrafts({})
    setSpecialDayDraft({ date: '', title: '', place: '', memo: '', repeatsYearly: true })
  }

  async function enterGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const nickname = String(data.get('nickname') ?? '').trim()
    const password = String(data.get('password') ?? '')
    if (!nickname || password.trim().length < 4) {
      setEntryError('닉네임과 4자 이상 비밀번호를 입력해주세요.')
      return
    }

    if (isRemotePersistenceEnabled()) {
      try {
        setEntryError(null)
        setSyncStatus('syncing')
        const result = await enterRemoteParticipant(group.shareId, accessKeyFor(group, session.role), nickname, password)
        const nextGroup = withDefaultGroupFields(result.state)
        const displayMonth = currentMonth()
        const nextSession: SessionState = {
          ...session,
          participantId: result.participantId,
          view: 'schedule',
          selectedMonth: displayMonth,
        }
        saveGroup(nextGroup)
        setGroup(nextGroup)
        setSelectedMonth(displayMonth)
        setSyncStatus('synced')
        updateSession(nextSession)
      } catch (error) {
        console.error(error)
        setSyncStatus('error')
        setEntryError(participantPasswordErrorLabel(error))
      }
      return
    }

    const existing = activeParticipants.find((member) => member.nickname === nickname)
    const nextParticipant =
      existing ??
      ({
        id: newId(),
        nickname,
        color: palette[activeParticipants.length % palette.length],
      } satisfies Participant)
    const nextGroup = existing
      ? group
      : { ...group, participants: [...group.participants, nextParticipant] }
    const displayMonth = currentMonth()
    persist(nextGroup, nextParticipant.id)
    setSelectedMonth(displayMonth)
    updateSession({ ...session, participantId: nextParticipant.id, view: 'schedule', selectedMonth: displayMonth })
  }

  function changeView(view: View) {
    setLinkMenuOpen(false)
    setProfileMenuOpen(false)
    setMobileMenuOpen(false)
    setMobileScheduleTool(null)
    updateSession({ ...session, view })
  }

  function openMobileScheduleTool(tool: Exclude<MobileScheduleTool, null>) {
    setLinkMenuOpen(false)
    setProfileMenuOpen(false)
    setMobileMenuOpen(false)
    setMobileScheduleTool(tool)
    updateSession({ ...session, view: 'schedule' })
  }

  function changeLedgerTab(ledgerTab: LedgerTab) {
    updateSession({ ...session, view: 'ledger', ledgerTab })
  }

  function changeMonth(month: string) {
    if (!isMonth(month)) return
    setSelectedMonth(month)
    updateSession({ ...session, selectedMonth: month })
  }

  function renameSelf(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (!participant) return
    const data = new FormData(form)
    const nickname = String(data.get('nickname') ?? '').trim()
    const password = String(data.get('password') ?? '')
    if (!nickname || nickname === participant.nickname) {
      form.reset()
      return
    }
    if (password.trim().length < 4) {
      setProfileError('현재 닉네임 비밀번호를 입력해주세요.')
      return
    }
    const nicknameKey = normalizeNickname(nickname)
    const duplicate = group.participants.some(
      (member) => isActiveParticipant(member) && member.id !== participant.id && normalizeNickname(member.nickname) === nicknameKey,
    )
    if (duplicate) {
      setProfileError('이미 쓰고 있는 닉네임입니다.')
      return
    }

    setProfileError(null)
    const nextGroup = {
      ...group,
      participants: group.participants.map((member) =>
        member.id === participant.id ? { ...member, nickname } : member,
      ),
    }
    if (!isRemotePersistenceEnabled()) {
      persist(nextGroup, participant.id)
      return
    }

    const saveSequence = saveSequenceRef.current + 1
    saveSequenceRef.current = saveSequence
    setSyncStatus('syncing')
    void saveRemoteGroup(nextGroup, accessKeyFor(group, session.role), participant.id, password)
      .then((savedGroup) => {
        if (saveSequence !== saveSequenceRef.current) return
        const remoteGroup = withDefaultGroupFields(savedGroup)
        saveGroup(remoteGroup)
        setGroup(remoteGroup)
        setGroupNameDraft(remoteGroup.name)
        window.history.replaceState(null, '', routeToHash(remoteGroup, session))
        setSyncStatus('synced')
        form.reset()
      })
      .catch((error) => {
        if (saveSequence !== saveSequenceRef.current) return
        console.error(error)
        setProfileError(participantPasswordErrorLabel(error))
        setSyncStatus('error')
      })
  }

  function toggleAvailability(date: string) {
    if (!participant) return
    const existing = group.availability.find(
      (entry) => entry.date === date && entry.participantId === participant.id,
    )
    const availability = existing
      ? group.availability.filter((entry) => entry.id !== existing.id)
      : [...group.availability, { id: newId(), participantId: participant.id, date }]
    persist({ ...group, availability }, participant.id)
  }

  function setAvailabilityForDates(dates: string[], selected: boolean) {
    if (!participant || dates.length === 0) return
    const targetDates = new Set(dates)
    const existingDates = new Set(
      group.availability
        .filter((entry) => entry.participantId === participant.id)
        .map((entry) => entry.date),
    )
    const hasChange = selected
      ? dates.some((date) => !existingDates.has(date))
      : dates.some((date) => existingDates.has(date))
    if (!hasChange) return

    const availability = selected
      ? [
          ...group.availability,
          ...dates
            .filter((date) => !existingDates.has(date))
            .map((date) => ({ id: newId(), participantId: participant.id, date })),
        ]
      : group.availability.filter(
          (entry) => entry.participantId !== participant.id || !targetDates.has(entry.date),
        )
    persist({ ...group, availability }, participant.id)
  }

  function changeSpecialDayDraft(field: keyof SpecialDayDraft, value: string | boolean) {
    setSpecialDayDraft({ ...specialDayDraft, [field]: value })
  }

  function addSpecialDay() {
    const date = specialDayDraft.date.trim()
    const title = specialDayDraft.title.trim()
    const place = specialDayDraft.place.trim()
    const memo = specialDayDraft.memo.trim()
    if (!date || !title) return

    persist({
      ...group,
      specialDays: [
        {
          id: newId(),
          date,
          title,
          place,
          memo,
          repeatsYearly: specialDayDraft.repeatsYearly,
        },
        ...group.specialDays,
      ],
    })
    setSpecialDayDraft({ date: '', title: '', place: '', memo: '', repeatsYearly: true })
  }

  function requestDeleteConfirmation(label: string, onConfirm: () => void) {
    setPendingConfirmation({
      title: '삭제할까요?',
      message: `${label} 항목을 삭제합니다. 삭제한 내용은 되돌릴 수 없습니다.`,
      confirmLabel: '삭제',
      onConfirm,
    })
  }

  function confirmPendingAction() {
    const confirmation = pendingConfirmation
    if (!confirmation) return
    setPendingConfirmation(null)
    confirmation.onConfirm()
  }

  function deleteSpecialDay(id: string) {
    const specialDay = group.specialDays.find((entry) => entry.id === id)
    requestDeleteConfirmation(specialDay?.title ?? '기념일', () => {
      persist({ ...group, specialDays: group.specialDays.filter((specialDay) => specialDay.id !== id) })
    })
  }

  function updateSpecialDay(
    id: string,
    nextEntry: { date: string; title: string; place: string; memo: string; repeatsYearly: boolean },
  ) {
    const date = nextEntry.date.trim()
    const title = nextEntry.title.trim()
    const place = nextEntry.place.trim()
    const memo = nextEntry.memo.trim()
    if (!date || !title) return false
    persist({
      ...group,
      specialDays: group.specialDays.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              date,
              title,
              place,
              memo,
              repeatsYearly: nextEntry.repeatsYearly,
            }
          : entry,
      ),
    })
    return true
  }

  function createMeetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    const date = String(data.get('date') ?? '').trim()
    const place = String(data.get('place') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    if (!title) return

    const nextRecord: MeetupRecord = {
      id: newId(),
      title,
      date,
      place,
      memo,
    }
    persist({ ...group, meetups: [nextRecord, ...group.meetups] })
    event.currentTarget.reset()
  }

  function addDue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(event.currentTarget)
    const participantId = String(data.get('participantId') ?? '')
    const amount = Number(data.get('amount') ?? 0)
    const date = String(data.get('date') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    const keepContinuous = data.get('keepContinuous') === 'on'
    if (!participantId || amount <= 0) return

    persist({
      ...group,
      dues: [
        {
          id: newId(),
          participantId,
          amount,
          date: date || today(),
          memo: memo || '회비',
        },
        ...group.dues,
      ],
    })
    resetLedgerForm(form, keepContinuous, {
      participantId,
      date: date || today(),
      memo,
    })
  }

  function addBulkDues(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const participantIds = data.getAll('participantIds').map(String).filter(Boolean)
    const amount = Number(data.get('amount') ?? 0)
    const startMonth = String(data.get('startMonth') ?? '').trim()
    const endMonth = String(data.get('endMonth') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim() || '회비'
    if (participantIds.length === 0 || amount <= 0 || !isMonth(startMonth) || !isMonth(endMonth)) return

    const months = monthsBetween(startMonth, endMonth)
    if (months.length === 0) return

    const existingKeys = new Set(
      group.dues.map((entry) => `${entry.participantId}:${entry.date}:${entry.amount}:${entry.memo}`),
    )
    const nextDues = months.flatMap((month) =>
      participantIds
        .map((participantId) => ({
          id: newId(),
          participantId,
          amount,
          date: `${month}-01`,
          memo,
        }))
        .filter((entry) => !existingKeys.has(`${entry.participantId}:${entry.date}:${entry.amount}:${entry.memo}`)),
    )
    if (nextDues.length === 0) return

    persist({
      ...group,
      dues: [...nextDues, ...group.dues],
    })
    form.reset()
  }

  function addIncome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const amount = Number(data.get('amount') ?? 0)
    const date = String(data.get('date') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    if (amount <= 0) return

    persist({
      ...group,
      incomes: [
        {
          id: newId(),
          amount,
          date: date || today(),
          memo: memo || '기타 수입',
        },
        ...group.incomes,
      ],
    })
    form.reset()
  }

  function updateDueTargets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManageLedger) return

    const data = new FormData(event.currentTarget)
    const dueTargets = activeParticipants.flatMap((member) => {
      const monthlyAmount = normalizeDueTargetAmount(data.get(dueTargetFieldName(member.id)))
      return monthlyAmount > 0 ? [{ participantId: member.id, monthlyAmount }] : []
    })

    persist({ ...group, dueTargets })
  }

  function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(event.currentTarget)
    const payerName = String(data.get('payerName') ?? '').trim()
    const amount = Number(data.get('amount') ?? 0)
    const date = String(data.get('date') ?? '').trim()
    const category = String(data.get('category') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    const meetupId = normalizeMeetupId(group.meetups, String(data.get('meetupId') ?? '').trim())
    const keepContinuous = data.get('keepContinuous') === 'on'
    const selectedSplitIds = data
      .getAll('splitParticipantIds')
      .map((value) => String(value))
      .filter(Boolean)
    const splitParticipantIds = normalizeExpenseSplitParticipantIds(selectedSplitIds, activeParticipants)
    if (!payerName || amount <= 0 || !category) return
    if (activeParticipants.length === 0) return
    if (selectedSplitIds.length === 0) return

    persist({
      ...group,
      expenses: [
        {
          id: newId(),
          payerName,
          amount,
          date: date || today(),
          category,
          memo: memo || category,
          ...(meetupId ? { meetupId } : {}),
          ...(splitParticipantIds ? { splitParticipantIds } : {}),
        },
        ...group.expenses,
      ],
    })
    resetLedgerForm(form, keepContinuous, {
      payerName,
      date: date || today(),
      category,
      meetupId: meetupId ?? '',
    })
  }

  function deleteDue(id: string) {
    const entry = group.dues.find((entry) => entry.id === id)
    const participantLabel = group.participants.find((member) => member.id === entry?.participantId)?.nickname
    const label = [participantLabel, entry?.memo, entry ? krw.format(entry.amount) : undefined].filter(Boolean).join(' · ')
    requestDeleteConfirmation(label || '납부내역', () => {
      persist({ ...group, dues: group.dues.filter((entry) => entry.id !== id) })
    })
  }

  function deleteIncome(id: string) {
    const entry = group.incomes.find((entry) => entry.id === id)
    const label = ['기타 수입', entry?.memo, entry ? krw.format(entry.amount) : undefined].filter(Boolean).join(' · ')
    requestDeleteConfirmation(label || '기타 수입', () => {
      persist({ ...group, incomes: group.incomes.filter((entry) => entry.id !== id) })
    })
  }

  function updateDue(id: string, nextEntry: { participantId: string; amount: number; date: string; memo: string }) {
    if (!nextEntry.participantId || nextEntry.amount <= 0) return
    persist({
      ...group,
      dues: group.dues.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              participantId: nextEntry.participantId,
              amount: nextEntry.amount,
              date: nextEntry.date || today(),
              memo: nextEntry.memo || '회비',
            }
          : entry,
      ),
    })
  }

  function updateIncome(id: string, nextEntry: { amount: number; date: string; memo: string }) {
    if (nextEntry.amount <= 0) return
    persist({
      ...group,
      incomes: group.incomes.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              amount: nextEntry.amount,
              date: nextEntry.date || today(),
              memo: nextEntry.memo || '기타 수입',
            }
          : entry,
      ),
    })
  }

  function deleteExpense(id: string) {
    const entry = group.expenses.find((entry) => entry.id === id)
    const label = [entry?.memo, entry?.category, entry ? krw.format(entry.amount) : undefined].filter(Boolean).join(' · ')
    requestDeleteConfirmation(label || '사용내역', () => {
      persist({ ...group, expenses: group.expenses.filter((entry) => entry.id !== id) })
    })
  }

  function updateExpense(
    id: string,
    nextEntry: {
      payerName: string
      amount: number
      date: string
      category: string
      memo: string
      meetupId?: string
      splitParticipantIds?: string[]
    },
  ) {
    if (!nextEntry.payerName || nextEntry.amount <= 0 || !nextEntry.category) return
    if (activeParticipants.length === 0) return
    if (nextEntry.splitParticipantIds && nextEntry.splitParticipantIds.length === 0) return
    const meetupId = normalizeMeetupId(group.meetups, nextEntry.meetupId ?? '')
    const splitParticipantIds = normalizeExpenseSplitParticipantIds(
      nextEntry.splitParticipantIds ?? [],
      activeParticipants,
    )
    persist({
      ...group,
      expenses: group.expenses.map((entry) =>
        entry.id === id
          ? updateExpenseEntry(entry, {
              payerName: nextEntry.payerName,
              amount: nextEntry.amount,
              date: nextEntry.date || today(),
              category: nextEntry.category,
              memo: nextEntry.memo || nextEntry.category,
              meetupId,
              splitParticipantIds,
            })
          : entry,
      ),
    })
  }

  function deleteMeetup(id: string) {
    const meetup = group.meetups.find((record) => record.id === id)
    requestDeleteConfirmation(meetup?.title ?? '모임기록', () => {
      persist({ ...group, meetups: group.meetups.filter((record) => record.id !== id) })
    })
  }

  function updateMeetup(id: string, nextRecord: { title: string; date: string; place: string; memo: string }) {
    const title = nextRecord.title.trim()
    if (!title) return
    persist({
      ...group,
      meetups: group.meetups.map((record) =>
        record.id === id
          ? {
              ...record,
              title,
              date: nextRecord.date.trim(),
              place: nextRecord.place.trim(),
              memo: nextRecord.memo.trim(),
            }
          : record,
      ),
    })
  }

  function renameGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isOwner) return
    const name = groupNameDraft.trim()
    if (!name || name === group.name) return
    persist({ ...group, name })
  }

  function updateShareSetting(field: keyof GroupState['settings'], checked: boolean) {
    if (!isOwner) return
    persist({
      ...group,
      settings: {
        ...group.settings,
        [field]: checked,
      },
    })
  }

  function rotateOwnerLink() {
    if (!isOwner) return
    const confirmed = window.confirm('기존 모임장 링크가 즉시 무효화됩니다. 새 링크를 재발급할까요?')
    if (!confirmed) return
    const currentOwnerKey = group.ownerKey
    if (!isRemotePersistenceEnabled()) {
      persist({ ...group, ownerKey: `owner-${tokenPart(16)}` })
      return
    }

    const saveSequence = saveSequenceRef.current + 1
    saveSequenceRef.current = saveSequence
    setSyncStatus('syncing')
    void rotateRemoteOwnerLink(group, currentOwnerKey)
      .then((savedGroup) => {
        if (saveSequence !== saveSequenceRef.current) return
        const remoteGroup = withDefaultGroupFields(savedGroup)
        saveGroup(remoteGroup)
        setGroup(remoteGroup)
        window.history.replaceState(null, '', routeToHash(remoteGroup, session))
        setSyncStatus('synced')
      })
      .catch((error) => {
        if (saveSequence !== saveSequenceRef.current) return
        console.error(error)
        setSyncStatus('error')
      })
  }

  function removeParticipant(member: Participant) {
    if (!isOwner || member.id === participant?.id || !isActiveParticipant(member)) return
    setPendingConfirmation({
      title: `${member.nickname}님을 제외할까요?`,
      message: '참여 가능 표시가 삭제되고, 멤버 링크 접근이 차단됩니다.',
      confirmLabel: '강퇴',
      onConfirm: () => {
        const removesTreasurer = member.id === group.treasurerParticipantId
        persist({
          ...group,
          treasurerParticipantId: removesTreasurer ? undefined : group.treasurerParticipantId,
          treasurerKey: removesTreasurer ? `treasurer-${tokenPart(16)}` : group.treasurerKey,
          blockedNicknameKeys: Array.from(new Set([...group.blockedNicknameKeys, normalizeNickname(member.nickname)])),
          participants: group.participants.map((candidate) =>
            candidate.id === member.id
              ? { ...candidate, leftAt: new Date().toISOString(), removalType: 'removed' }
              : candidate,
          ),
          availability: group.availability.filter((entry) => entry.participantId !== member.id),
        })
      },
    })
  }

  function assignTreasurer(member: Participant) {
    if (!isOwner || member.id === group.ownerParticipantId || !isActiveParticipant(member)) return
    persist({
      ...group,
      treasurerParticipantId: member.id,
      treasurerKey: `treasurer-${tokenPart(16)}`,
    })
  }

  function clearTreasurer() {
    if (!isOwner || !group.treasurerParticipantId) return
    persist({
      ...group,
      treasurerParticipantId: undefined,
      treasurerKey: `treasurer-${tokenPart(16)}`,
    })
  }

  async function createParticipant(nickname: string, password: string) {
    if (!isOwner) throw new Error('owner access required')
    const nicknameKey = normalizeNickname(nickname)
    if (!nicknameKey || password.trim().length < 4) throw new Error('nickname and password required')
    if (group.blockedNicknameKeys.includes(nicknameKey)) throw new Error('participant removed')
    const duplicate = group.participants.some((member) => isActiveParticipant(member) && normalizeNickname(member.nickname) === nicknameKey)
    if (duplicate) throw new Error('nickname already in use')

    if (isRemotePersistenceEnabled()) {
      const saveSequence = saveSequenceRef.current + 1
      saveSequenceRef.current = saveSequence
      setSyncStatus('syncing')
      try {
        const result = await enterRemoteParticipant(group.shareId, accessKeyFor(group, 'owner'), nickname, password)
        if (saveSequence !== saveSequenceRef.current) return
        const remoteGroup = withDefaultGroupFields(result.state)
        saveGroup(remoteGroup)
        setGroup(remoteGroup)
        setGroupNameDraft(remoteGroup.name)
        window.history.replaceState(null, '', routeToHash(remoteGroup, session))
        setSyncStatus('synced')
      } catch (error) {
        if (saveSequence !== saveSequenceRef.current) return
        setSyncStatus('error')
        throw error
      }
      return
    }

    const nextParticipant = {
      id: newId(),
      nickname,
      color: palette[activeParticipants.length % palette.length],
    } satisfies Participant
    persist({ ...group, participants: [...group.participants, nextParticipant] })
  }

  async function resetParticipantPassword(member: Participant, password: string) {
    if (!isOwner || !isRemotePersistenceEnabled()) throw new Error('owner access required')
    await resetRemoteParticipantPassword(group.shareId, accessKeyFor(group, 'owner'), member.id, password)
  }

  async function transferOwner(member: Participant) {
    if (!isOwner || !isRemotePersistenceEnabled()) throw new Error('owner access required')
    if (!isActiveParticipant(member) || member.id === group.ownerParticipantId) throw new Error('new owner participant invalid')
    const nextGroup = await transferRemoteOwner(group.shareId, accessKeyFor(group, 'owner'), member.id)
    const remoteGroup = withDefaultGroupFields(nextGroup)
    const nextSession: SessionState = {
      shareId: remoteGroup.shareId,
      role: 'member',
      participantId,
      view: 'schedule',
      ledgerTab: 'dues',
      selectedMonth: currentMonth(),
    }
    saveGroup(remoteGroup)
    setGroup(remoteGroup)
    setGroupNameDraft(remoteGroup.name)
    markOwnerAccessNoticeSeen(remoteGroup)
    setDismissedOwnerAccessNoticeKey(ownerAccessNoticeKey(remoteGroup))
    setSession(nextSession)
    saveSession(nextSession)
    window.history.replaceState(null, '', routeToHash(remoteGroup, nextSession))
    setSyncStatus('synced')
  }

  function leaveGroup() {
    if (!participant || isOwner) return
    const password = leavePassword.trim()
    if (password.length < 4) {
      setLeaveError('현재 닉네임 비밀번호를 입력해주세요.')
      return
    }
    const confirmed = window.confirm(
      [
        '모임에서 탈퇴하면 내 출석 표시와 개인 메모가 삭제됩니다.',
        '회비 납부 기록은 정산 이력으로 보존됩니다.',
        '탈퇴할까요?',
      ]
        .filter(Boolean)
        .join('\n'),
    )
    if (!confirmed) return

    const shareId = group.shareId
    const accessKey = accessKeyFor(group, session.role)
    setLeaveError(null)
    setSyncStatus('syncing')
    void leaveRemoteGroup(shareId, accessKey, participant.id, password)
      .then((savedGroup) => {
        const remoteGroup = withDefaultGroupFields(savedGroup)
        saveGroup(remoteGroup)
        setGroup(remoteGroup)
        resetGroupScopedUi()
        clearGroupSession(shareId)
        setLeavePassword('')
        const nextRole = session.role === 'treasurer' && participant.id === group.treasurerParticipantId ? 'member' : session.role
        const nextSession: SessionState = {
          shareId,
          role: nextRole,
          view: 'schedule',
          ledgerTab: 'dues',
          selectedMonth: currentMonth(),
        }
        setSession(nextSession)
        window.history.replaceState(null, '', routeToHash(remoteGroup, nextSession))
        setSyncStatus('synced')
      })
      .catch((error) => {
        console.error(error)
        setLeaveError(participantPasswordErrorLabel(error))
        setSyncStatus('error')
      })
  }

  function changeMemberNoteDraft(subjectParticipantId: string, note: string) {
    setMemberNoteDrafts((drafts) => ({ ...drafts, [subjectParticipantId]: note }))
  }

  function saveMemberNote(subjectParticipantId: string) {
    if (!participant) return
    const note = memberNoteDrafts[subjectParticipantId] ?? ''
    const savedNote = memberNotes.find((memberNote) => memberNote.subjectParticipantId === subjectParticipantId)?.note ?? ''
    if (note === savedNote) return
    const noteShareId = group.shareId
    void saveRemoteMemberNote(noteShareId, accessKeyFor(group, session.role), participant.id, subjectParticipantId, note)
      .then((notes) => {
        if (parseGroupRoute()?.shareId !== noteShareId) return
        setMemberNotes(notes)
        setMemberNoteDrafts(Object.fromEntries(notes.map((memberNote) => [memberNote.subjectParticipantId, memberNote.note])))
      })
      .catch((error) => {
        console.error(error)
        setSyncStatus('error')
      })
  }

  async function copyLink(label: string, url: string) {
    await navigator.clipboard?.writeText(url)
    setCopied(label)
    window.setTimeout(() => setCopied(null), 1400)
  }

  function createGroupFromHome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('groupName') ?? '').trim()
    if (!name) return

    const nickname = homeDraft.nickname.trim()
    const password = homeDraft.password
    if (!nickname || password.trim().length < 4) return
    const firstParticipant: Participant = {
      id: newId(),
      nickname,
      color: palette[0],
    }
    const nextGroup = createGroup(name, homeDraft.month, firstParticipant, homeDraft.availability)
    const actionSequence = saveSequenceRef.current + 1
    saveSequenceRef.current = actionSequence
    const nextSession: SessionState = {
      shareId: nextGroup.shareId,
      role: 'owner',
      participantId: firstParticipant?.id,
      view: 'schedule',
      ledgerTab: 'dues',
      selectedMonth: nextGroup.month,
    }

    setGroup(nextGroup)
    setSelectedMonth(nextGroup.month)
    setGroupNameDraft(nextGroup.name)
    setSession(nextSession)
    saveGroup(nextGroup)
    if (isRemotePersistenceEnabled()) {
      setSyncStatus('syncing')
      void (async () => {
        try {
          const savedGroup = await saveRemoteGroup(nextGroup, accessKeyFor(nextGroup, nextSession.role), firstParticipant?.id)
          if (actionSequence !== saveSequenceRef.current) return
          const result = await enterRemoteParticipant(savedGroup.shareId, accessKeyFor(savedGroup, nextSession.role), nickname, password)
          if (actionSequence !== saveSequenceRef.current) return
          const remoteGroup = withDefaultGroupFields(result.state)
          saveGroup(remoteGroup)
          setGroup(remoteGroup)
          setSelectedMonth(nextSession.selectedMonth ?? currentMonth())
          setGroupNameDraft(remoteGroup.name)
          resetGroupScopedUi()
          const remoteSession = { ...nextSession, participantId: result.participantId }
          setSession(remoteSession)
          saveSession(remoteSession)
          window.history.replaceState(null, '', routeToHash(remoteGroup, remoteSession))
          setSyncStatus('synced')
        } catch (error) {
          if (actionSequence !== saveSequenceRef.current) return
          console.error(error)
          setSyncStatus('error')
        }
      })()
    }
    saveSession(nextSession)
    window.history.replaceState(null, '', routeToHash(nextGroup, nextSession))
  }

  function changeOwnerLoginDraft(field: keyof OwnerLoginDraft, value: string) {
    setOwnerLoginDraft({ ...ownerLoginDraft, [field]: value })
  }

  function loginOwnerFromHome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ownerLoginDraft.groupCode.trim() || !ownerLoginDraft.nickname.trim() || ownerLoginDraft.password.trim().length < 4) {
      setOwnerLoginError('모임 코드, 모임장 닉네임, 4자 이상 비밀번호를 입력해주세요.')
      return
    }

    setOwnerLoginError(null)
    setSyncStatus('syncing')
    const actionSequence = saveSequenceRef.current + 1
    saveSequenceRef.current = actionSequence
    void (async () => {
      try {
        const result = await loginRemoteOwner(
          ownerLoginDraft.groupCode,
          ownerLoginDraft.nickname,
          ownerLoginDraft.password,
        )
        if (actionSequence !== saveSequenceRef.current) return
        const remoteGroup = withDefaultGroupFields(result.state)
        const displayMonth = currentMonth()
        const ownerSession: SessionState = {
          shareId: remoteGroup.shareId,
          role: 'owner',
          participantId: result.participantId,
          view: 'manage',
          ledgerTab: 'dues',
          selectedMonth: displayMonth,
        }
        saveGroup(remoteGroup)
        setGroup(remoteGroup)
        setSelectedMonth(displayMonth)
        setGroupNameDraft(remoteGroup.name)
        resetGroupScopedUi()
        setSession(ownerSession)
        saveSession(ownerSession)
        window.history.replaceState(null, '', routeToHash(remoteGroup, ownerSession))
        setSyncStatus('synced')
      } catch (error) {
        if (actionSequence !== saveSequenceRef.current) return
        console.error(error)
        setOwnerLoginError(participantPasswordErrorLabel(error))
        setSyncStatus('error')
      }
    })()
  }

  function openOwnerLoginHome() {
    setLeaveHomeConfirmOpen(true)
  }

  function confirmOwnerLoginHome() {
    const nextGroup = defaultGroup()
    saveSequenceRef.current += 1
    clearGroupLocalAccess(group.shareId)
    setOwnerLoginDraft({ groupCode: '', nickname: '', password: '' })
    setOwnerLoginError(null)
    resetGroupScopedUi()
    setGroup(nextGroup)
    setGroupNameDraft(nextGroup.name)
    setSelectedMonth(nextGroup.month)
    setSession(routeFromHash(nextGroup))
    setSyncStatus('local')
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    bumpRouteVersion()
  }

  function changeHomeMonth(month: string) {
    if (!isMonth(month)) return
    setHomeDraft({ ...homeDraft, month })
  }

  function moveHomeMonth(offset: number) {
    changeHomeMonth(shiftMonth(homeDraft.month, offset))
  }

  function changeHomeNickname(nickname: string) {
    setHomeDraft({ ...homeDraft, nickname })
  }

  function changeHomePassword(password: string) {
    setHomeDraft({ ...homeDraft, password })
  }

  function toggleHomeAvailability(date: string) {
    const availability = homeDraft.availability.includes(date)
      ? homeDraft.availability.filter((candidate) => candidate !== date)
      : [...homeDraft.availability, date]
    setHomeDraft({ ...homeDraft, availability })
  }

  if (isInviteRoute() && !isGroupRoute(group) && syncStatus === 'loading') {
    return <LoadingInviteScreen />
  }

  if (isInviteRoute() && !isGroupRoute(group)) {
    return <InvalidInviteScreen />
  }

  if (!isGroupRoute(group)) {
    return (
      <HomeScreen
        draft={homeDraft}
        ownerLoginDraft={ownerLoginDraft}
        ownerLoginError={ownerLoginError}
        calendarCells={buildCalendarCells(homeDraft.month)}
        onChangeMonth={changeHomeMonth}
        onChangeNickname={changeHomeNickname}
        onChangeOwnerLoginDraft={changeOwnerLoginDraft}
        onChangePassword={changeHomePassword}
        onCreateGroup={createGroupFromHome}
        onMoveMonth={moveHomeMonth}
        onLoginOwner={loginOwnerFromHome}
        onToggleAvailability={toggleHomeAvailability}
      />
    )
  }

  if (!participant) {
    return (
      <main className="landing-shell">
        <section className="landing-panel narrow">
          <p className="eyebrow">{roleLabel(session.role)} 입장</p>
          <h1>{group.name}</h1>
          <form onSubmit={enterGroup} className="nickname-form">
            <input name="nickname" placeholder="예: 멤버 A" autoFocus />
            <input name="password" type="password" placeholder="닉네임 비밀번호" />
            <button type="submit" className="primary-action">
              <DoorOpen size={16} />
              입장
            </button>
          </form>
          {entryError && <p className="form-error">{entryError}</p>}
        </section>
      </main>
    )
  }

  const workspaceClassName = `workspace ${
    session.view === 'ledger' ? 'ledger-workspace' : session.view === 'manage' ? 'management-workspace' : 'schedule-workspace'
  }`

  return (
    <main className="app-shell">
      {ownerAccessNoticeOpen && (
        <OwnerAccessNotice
          copied={copied}
          onClose={() => {
            markOwnerAccessNoticeSeen(group)
            setDismissedOwnerAccessNoticeKey(currentOwnerAccessNoticeKey)
          }}
          onCopyGroupCode={() => copyLink('groupCode', groupCodeLabel(group.shareId))}
          onCopyOwnerLink={() => copyLink('owner', ownerUrl)}
        />
      )}
      {pendingConfirmation && (
        <ConfirmActionDialog
          title={pendingConfirmation.title}
          message={pendingConfirmation.message}
          confirmLabel={pendingConfirmation.confirmLabel}
          onCancel={() => setPendingConfirmation(null)}
          onConfirm={confirmPendingAction}
        />
      )}
      {leaveHomeConfirmOpen && (
        <div className="dialog-backdrop" role="presentation">
          <section
            className="leave-home-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-home-title"
          >
            <div className="dialog-warning-icon" aria-hidden="true">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h3 id="leave-home-title">나갈까요?</h3>
            </div>
            <div className="leave-home-dialog-actions">
              <button type="button" className="secondary-action" onClick={() => setLeaveHomeConfirmOpen(false)}>
                머무르기
              </button>
              <button type="button" className="danger-action text-danger-action" onClick={confirmOwnerLoginHome}>
                나가기
              </button>
            </div>
          </section>
        </div>
      )}

      <aside className="sidebar">
        <div className="app-header-inner">
          <button type="button" className="brand app-brand-home" aria-label="달력으로 이동" onClick={() => changeView('schedule')}>
            <div className="brand-mark">W</div>
            <div className="brand-copy">
              <strong className="brand-name">We Never Meet</strong>
              <div className="brand-title-row">
                <h1>{group.name}</h1>
                <SyncPill status={syncStatus} className="desktop-header-sync" />
              </div>
            </div>
          </button>

          <MobileHeaderMenu
            open={mobileMenuOpen}
            onOpenChange={setMobileMenuOpen}
            participant={participant}
            displayRoleLabel={displayRoleLabel}
            syncStatus={syncStatus}
            isOwner={isOwner}
            canManageLedger={canManageLedger}
            canCopyMemberLink={canCopyMemberLink}
            memberUrl={memberUrl}
            ownerUrl={ownerUrl}
            copied={copied}
            profileError={profileError}
            changeView={changeView}
            openMobileScheduleTool={openMobileScheduleTool}
            renameSelf={renameSelf}
            setProfileError={setProfileError}
            copyLink={copyLink}
            openOwnerLoginHome={openOwnerLoginHome}
          />

          <div className="header-tools">
            <div className="header-profile-group">
              <section className="identity-card header-identity">
                <span style={{ background: participant.color }} aria-hidden="true" />
                <strong>{participant.nickname}</strong>
                <small>{displayRoleLabel}</small>
              </section>

              <details
                className="profile-menu"
                open={profileMenuOpen}
                onToggle={(event) => {
                  const isOpen = event.currentTarget.open
                  setProfileMenuOpen(isOpen)
                  if (isOpen) setLinkMenuOpen(false)
                }}
              >
                <summary>
                  <Settings size={16} />
                  내 정보
                </summary>
                <div className="profile-menu-stack">
                  <form className="profile-menu-popover" onSubmit={renameSelf}>
                    <label>
                      닉네임
                      <input
                        key={participant.id}
                        name="nickname"
                        defaultValue={participant.nickname}
                        maxLength={20}
                        onChange={() => setProfileError(null)}
                      />
                    </label>
                    <label>
                      현재 비밀번호
                      <input
                        name="password"
                        type="password"
                        placeholder="닉네임 비밀번호"
                        onChange={() => setProfileError(null)}
                      />
                    </label>
                    <button type="submit" className="primary-action">
                      저장
                    </button>
                    {profileError && <small className="form-error">{profileError}</small>}
                  </form>
                  {!isOwner && (
                    <div className="profile-menu-danger">
                      <label>
                        현재 비밀번호
                        <input
                          type="password"
                          placeholder="닉네임 비밀번호"
                          value={leavePassword}
                          onChange={(event) => {
                            setLeavePassword(event.currentTarget.value)
                            setLeaveError(null)
                          }}
                        />
                      </label>
                      <button type="button" className="danger-action text-danger-action" onClick={leaveGroup}>
                        <LogOut size={15} />
                        모임 탈퇴
                      </button>
                      {leaveError && <small className="form-error">{leaveError}</small>}
                      <small>내 출석과 개인 메모는 삭제되고, 회비 납부 기록은 보존됩니다.</small>
                    </div>
                  )}
                </div>
              </details>
            </div>

            <div className="header-action-group">
              {(canCopyMemberLink || isOwner) && (
                <details
                  className="link-menu"
                  open={linkMenuOpen}
                  onToggle={(event) => {
                    const isOpen = event.currentTarget.open
                    setLinkMenuOpen(isOpen)
                    if (isOpen) setProfileMenuOpen(false)
                  }}
                >
                  <summary>
                    <ClipboardList size={16} />
                    입장 링크
                  </summary>
                  <div className="link-menu-popover">
                    {canCopyMemberLink && (
                      <button type="button" onClick={() => copyLink('member', memberUrl)}>
                        <Copy size={15} />
                        멤버 링크 복사
                      </button>
                    )}
                    {isOwner && (
                      <button type="button" onClick={() => copyLink('owner', ownerUrl)}>
                        <Crown size={15} />
                        모임장 링크 복사
                      </button>
                    )}
                    {copied && <small>{copiedLabel(copied)} 복사됨</small>}
                  </div>
                </details>
              )}
              <button type="button" className="header-home-action" onClick={openOwnerLoginHome}>
                <House size={16} />
                처음 화면으로
              </button>
            </div>
          </div>
        </div>
      </aside>

      <nav className="mobile-primary-nav" aria-label="주요 기능">
        <button
          type="button"
          className={session.view === 'schedule' ? 'active' : undefined}
          aria-current={session.view === 'schedule' ? 'page' : undefined}
          onClick={() => changeView('schedule')}
        >
          <CalendarCheck size={18} />
          <span>달력</span>
        </button>
        <button
          type="button"
          className={session.view === 'ledger' ? 'active' : undefined}
          aria-current={session.view === 'ledger' ? 'page' : undefined}
          onClick={() => changeView('ledger')}
        >
          <PiggyBank size={18} />
          <span>회비장</span>
        </button>
      </nav>

      <section className={workspaceClassName}>
        <header className="topbar">
          <nav className="view-tabs" aria-label="앱 화면">
            <NavButton
              id="view-tab-schedule"
              controls="view-panel-schedule"
              active={session.view === 'schedule'}
              icon={<CalendarCheck size={17} />}
              label="달력"
              onClick={() => changeView('schedule')}
            />
            <NavButton
              id="view-tab-ledger"
              controls="view-panel-ledger"
              active={session.view === 'ledger'}
              icon={<PiggyBank size={17} />}
              label="회비장"
              onClick={() => changeView('ledger')}
            />
            {isOwner && (
              <NavButton
                id="view-tab-manage"
                controls="view-panel-manage"
                active={session.view === 'manage'}
                icon={<Settings size={17} />}
                label="모임 관리"
                onClick={() => changeView('manage')}
              />
            )}
          </nav>
        </header>

        <div
          id={
            session.view === 'schedule'
              ? 'view-panel-schedule'
              : session.view === 'manage'
                ? 'view-panel-manage'
                : 'view-panel-ledger'
          }
          className="view-panel"
          role="tabpanel"
          aria-labelledby={
            session.view === 'schedule'
              ? 'view-tab-schedule'
              : session.view === 'manage'
                ? 'view-tab-manage'
                : 'view-tab-ledger'
          }
        >
          {session.view === 'schedule' ? (
            <ScheduleView
              group={group}
              calendarCells={calendarCells}
              month={selectedMonth}
              participant={participant}
              memberNoteDrafts={memberNoteDrafts}
              memberNotes={memberNotes}
              specialDayDraft={specialDayDraft}
              stats={participantStats}
              activeParticipantCount={activeParticipants.length}
              canManageLedger={canManageLedger}
              onChangeMonth={changeMonth}
              onChangeMemberNoteDraft={changeMemberNoteDraft}
              onMoveMonth={(offset) => changeMonth(shiftMonth(selectedMonth, offset))}
              onAddSpecialDay={addSpecialDay}
              onChangeSpecialDayDraft={changeSpecialDayDraft}
              onCreateMeetup={createMeetup}
              onDeleteSpecialDay={deleteSpecialDay}
              onUpdateSpecialDay={updateSpecialDay}
              onDeleteMeetup={deleteMeetup}
              onUpdateMeetup={updateMeetup}
              mobileScheduleTool={mobileScheduleTool}
              onCloseMobileScheduleTool={() => setMobileScheduleTool(null)}
              onSaveMemberNote={saveMemberNote}
              onSetAvailabilityForDates={setAvailabilityForDates}
              onToggleAvailability={toggleAvailability}
            />
          ) : session.view === 'ledger' ? (
            <LedgerView
              group={group}
              activeParticipants={activeParticipants}
              activeTab={session.ledgerTab}
              balance={balance}
              duesTotal={duesTotal}
              incomeTotal={incomeTotal}
              ledgerIncomeTotal={ledgerIncomeTotal}
              expenseTotal={expenseTotal}
              canManageLedger={canManageLedger}
              onAddDue={addDue}
              onAddBulkDues={addBulkDues}
              onAddIncome={addIncome}
              onAddExpense={addExpense}
              onChangeTab={changeLedgerTab}
              onDeleteDue={deleteDue}
              onDeleteIncome={deleteIncome}
              onDeleteExpense={deleteExpense}
              onUpdateDue={updateDue}
              onUpdateIncome={updateIncome}
              onUpdateExpense={updateExpense}
              onCreateMeetup={createMeetup}
              onDeleteMeetup={deleteMeetup}
              onUpdateMeetup={updateMeetup}
              onUpdateDueTargets={updateDueTargets}
            />
          ) : (
            <ManageView
              copied={copied}
              group={group}
              activeParticipants={activeParticipants}
              groupNameDraft={groupNameDraft}
              onChangeGroupNameDraft={setGroupNameDraft}
              onCopyGroupCode={() => copyLink('groupCode', groupCodeLabel(group.shareId))}
              onAssignTreasurer={assignTreasurer}
              onClearTreasurer={clearTreasurer}
              onCreateParticipant={createParticipant}
              onRemoveParticipant={removeParticipant}
              onResetParticipantPassword={resetParticipantPassword}
              onRenameGroup={renameGroup}
              onRotateOwnerLink={rotateOwnerLink}
              onTransferOwner={transferOwner}
              onUpdateShareSetting={updateShareSetting}
              selfParticipantId={participant.id}
              treasurerParticipant={treasurerParticipant}
            />
          )}
        </div>
      </section>
    </main>
  )
}

function InvalidInviteScreen() {
  return (
    <main className="landing-shell">
      <section className="landing-panel narrow">
        <p className="eyebrow">링크 오류</p>
        <h1>방을 찾을 수 없어요</h1>
        <p>모임장이 복사한 입장 링크를 다시 받아주세요.</p>
        <a className="primary-action text-link" href="/">
          처음부터 시작
        </a>
      </section>
    </main>
  )
}

function LoadingInviteScreen() {
  return (
    <main className="landing-shell">
      <section className="landing-panel narrow">
        <p className="eyebrow">입장 링크</p>
        <h1>방을 불러오는 중이에요</h1>
        <p>서버에 저장된 모임 정보를 확인하고 있습니다.</p>
      </section>
    </main>
  )
}

function ConfirmActionDialog({
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string
  message: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="leave-home-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-action-title">
        <div className="dialog-warning-icon" aria-hidden="true">
          <ShieldAlert size={24} />
        </div>
        <div>
          <h3 id="confirm-action-title">{title}</h3>
          <p>{message}</p>
        </div>
        <div className="leave-home-dialog-actions">
          <button type="button" className="secondary-action" onClick={onCancel}>
            취소
          </button>
          <button type="button" className="danger-action" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}

function OwnerAccessNotice({
  copied,
  onClose,
  onCopyGroupCode,
  onCopyOwnerLink,
}: {
  copied: string | null
  onClose: () => void
  onCopyGroupCode: () => void
  onCopyOwnerLink: () => void
}) {
  return (
    <div className="owner-login-dialog-backdrop" role="presentation">
      <section
        className="owner-login-dialog owner-access-warning"
        role="dialog"
        aria-modal="true"
        aria-labelledby="owner-login-dialog-title"
      >
        <div className="owner-warning-icon" aria-hidden="true">
          <ShieldAlert size={24} />
        </div>
        <div>
          <p className="eyebrow">모임장 권한 보관 필요</p>
          <h3 id="owner-login-dialog-title">이 URL을 지금 꼭 저장해두세요</h3>
          <p>
            모임장 URL은 이 모임의 관리자 열쇠입니다. 이 브라우저를 벗어나거나 기기를 바꾸면,
            저장해둔 모임장 URL 또는 모임 코드와 비밀번호가 있어야 다시 관리 화면에 들어올 수 있습니다.
          </p>
          <p className="owner-warning-note">
            단톡방이나 멤버에게 공유하지 말고, 개인 메모장/북마크/비밀번호 관리자처럼 본인만 볼 수 있는 곳에 보관하세요.
          </p>
        </div>
        <div className="owner-login-dialog-actions">
          <button type="button" className="primary-action" onClick={onCopyOwnerLink}>
            <Crown size={16} />
            모임장 URL 복사
          </button>
          <button type="button" className="secondary-action" onClick={onCopyGroupCode}>
            <Copy size={16} />
            모임 코드 복사
          </button>
          <button type="button" className="secondary-action" onClick={onClose}>
            보관했어요
          </button>
        </div>
        {copied && <small>{copiedLabel(copied)} 복사됨</small>}
      </section>
    </div>
  )
}




function NavButton({
  active,
  controls,
  icon,
  id,
  label,
  onClick,
}: {
  active: boolean
  controls: string
  icon: ReactNode
  id: string
  label: string
  onClick: () => void
}) {
  return (
    <button
      id={id}
      type="button"
      role="tab"
      aria-selected={active}
      aria-current={active ? 'page' : undefined}
      aria-controls={controls}
      className={active ? 'nav-button active' : 'nav-button'}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}

function resetLedgerForm(form: HTMLFormElement, keepContinuous: boolean, keepValues: Record<string, string>) {
  form.reset()
  if (!keepContinuous) return

  Object.entries(keepValues).forEach(([name, value]) => {
    const field = form.elements.namedItem(name)
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value
  })
  const keepCheckbox = form.elements.namedItem('keepContinuous')
  if (keepCheckbox instanceof HTMLInputElement) keepCheckbox.checked = true
  const amountInput = form.elements.namedItem('amount')
  if (amountInput instanceof HTMLInputElement) amountInput.focus()
}

function dueTargetFieldName(participantId: string) {
  return `dueTarget:${participantId}`
}

function normalizeMeetupId(meetups: MeetupRecord[], meetupId: string) {
  return meetups.some((meetup) => meetup.id === meetupId) ? meetupId : undefined
}

function updateExpenseEntry(
  entry: ExpenseEntry,
  nextEntry: {
    payerName: string
    amount: number
    date: string
    category: string
    memo: string
    meetupId?: string
    splitParticipantIds?: string[]
  },
): ExpenseEntry {
  const nextExpense: ExpenseEntry = {
    id: entry.id,
    payerName: nextEntry.payerName,
    amount: nextEntry.amount,
    date: nextEntry.date,
    category: nextEntry.category,
    memo: nextEntry.memo,
  }
  if (nextEntry.meetupId) nextExpense.meetupId = nextEntry.meetupId
  if (nextEntry.splitParticipantIds && nextEntry.splitParticipantIds.length > 0) {
    nextExpense.splitParticipantIds = [...nextEntry.splitParticipantIds]
  }
  return nextExpense
}

export default App
