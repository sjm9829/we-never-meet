import type { Dispatch, FormEvent, MutableRefObject, SetStateAction } from 'react'
import {
  accessKeyFor,
  enterRemoteParticipant,
  isRemotePersistenceEnabled,
  loginRemoteOwner,
  participantPasswordErrorLabel,
  saveRemoteGroup,
} from '../services/groupPersistence'
import {
  createGroup,
  defaultGroup,
  newId,
  palette,
  routeToHash,
  withDefaultGroupFields,
  type SyncStatus,
} from '../appState'
import { currentMonth } from '../lib/calendarUtils'
import { clearGroupLocalAccess } from '../lib/appSessionUtils'
import { loadRouteSession, saveGroup, saveSession } from '../services/localPersistence'
import type { GroupState, Participant, SessionState } from '../groupTypes'
import type { HomeDraft, OwnerLoginDraft } from '../types/ui'

export function useGroupEntryActions({
  activeParticipants,
  bumpRouteVersion,
  group,
  homeDraft,
  ownerLoginDraft,
  persist,
  resetGroupScopedUi,
  resetOwnerLoginDraft,
  saveSequenceRef,
  session,
  setEntryError,
  setGroup,
  setGroupNameDraft,
  setLeaveHomeConfirmOpen,
  setOwnerLoginError,
  setSelectedMonth,
  setSession,
  setSyncStatus,
  updateSession,
}: {
  activeParticipants: Participant[]
  bumpRouteVersion: () => void
  group: GroupState
  homeDraft: HomeDraft
  ownerLoginDraft: OwnerLoginDraft
  persist: (next: GroupState, actorParticipantId?: string) => void
  resetGroupScopedUi: () => void
  resetOwnerLoginDraft: () => void
  saveSequenceRef: MutableRefObject<number>
  session: SessionState
  setEntryError: Dispatch<SetStateAction<string | null>>
  setGroup: Dispatch<SetStateAction<GroupState>>
  setGroupNameDraft: Dispatch<SetStateAction<string>>
  setLeaveHomeConfirmOpen: Dispatch<SetStateAction<boolean>>
  setOwnerLoginError: Dispatch<SetStateAction<string | null>>
  setSelectedMonth: Dispatch<SetStateAction<string>>
  setSession: Dispatch<SetStateAction<SessionState>>
  setSyncStatus: Dispatch<SetStateAction<SyncStatus>>
  updateSession: (next: SessionState) => void
}) {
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

  function createGroupFromHome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('groupName') ?? '').trim()
    if (!name) {
      setEntryError('모임 이름을 입력해주세요.')
      return
    }

    const nickname = homeDraft.nickname.trim()
    const password = homeDraft.password
    if (!nickname || password.trim().length < 4) {
      setEntryError('닉네임과 4자 이상 비밀번호를 입력해주세요.')
      return
    }
    setEntryError(null)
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
    resetOwnerLoginDraft()
    resetGroupScopedUi()
    setGroup(nextGroup)
    setGroupNameDraft(nextGroup.name)
    setSelectedMonth(nextGroup.month)
    setSession(loadRouteSession(nextGroup))
    setSyncStatus('local')
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    bumpRouteVersion()
  }

  return {
    confirmOwnerLoginHome,
    createGroupFromHome,
    enterGroup,
    loginOwnerFromHome,
    openOwnerLoginHome,
  }
}
