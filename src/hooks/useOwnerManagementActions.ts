import type { Dispatch, FormEvent, MutableRefObject, SetStateAction } from 'react'
import {
  accessKeyFor,
  enterRemoteParticipant,
  isRemotePersistenceEnabled,
  resetRemoteParticipantPassword,
  rotateRemoteOwnerLink,
  transferRemoteOwner,
} from '../services/groupPersistence'
import {
  newId,
  palette,
  routeToHash,
  tokenPart,
  withDefaultGroupFields,
  type SyncStatus,
} from '../appState'
import { currentMonth } from '../lib/calendarUtils'
import { markOwnerAccessNoticeSeen, ownerAccessNoticeKey, saveGroup, saveSession } from '../services/localPersistence'
import type { GroupState, Participant, PaymentGuide, SessionState } from '../groupTypes'
import { isActiveParticipant, normalizeNickname } from '../lib/participantUtils'

export type PendingConfirmation = {
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
}

export function useOwnerManagementActions({
  activeParticipants,
  group,
  groupNameDraft,
  isOwner,
  participant,
  participantId,
  persist,
  saveSequenceRef,
  session,
  setDismissedOwnerAccessNoticeKey,
  setGroup,
  setGroupNameDraft,
  setPendingConfirmation,
  setSession,
  setSyncStatus,
}: {
  activeParticipants: Participant[]
  group: GroupState
  groupNameDraft: string
  isOwner: boolean
  participant: Participant | undefined
  participantId: string | undefined
  persist: (next: GroupState, actorParticipantId?: string) => void
  saveSequenceRef: MutableRefObject<number>
  session: SessionState
  setDismissedOwnerAccessNoticeKey: Dispatch<SetStateAction<string | null>>
  setGroup: Dispatch<SetStateAction<GroupState>>
  setGroupNameDraft: Dispatch<SetStateAction<string>>
  setPendingConfirmation: Dispatch<SetStateAction<PendingConfirmation | null>>
  setSession: Dispatch<SetStateAction<SessionState>>
  setSyncStatus: Dispatch<SetStateAction<SyncStatus>>
}) {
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

  function updatePaymentGuide(paymentGuide: PaymentGuide) {
    if (!isOwner) return
    persist({
      ...group,
      paymentGuide,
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

  return {
    assignTreasurer,
    clearTreasurer,
    createParticipant,
    removeParticipant,
    renameGroup,
    resetParticipantPassword,
    rotateOwnerLink,
    transferOwner,
    updatePaymentGuide,
    updateShareSetting,
  }
}
