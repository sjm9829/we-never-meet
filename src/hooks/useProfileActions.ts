import { useCallback, type FormEvent, type MutableRefObject, type Dispatch, type SetStateAction } from 'react'
import {
  accessKeyFor,
  isRemotePersistenceEnabled,
  leaveRemoteGroup,
  participantPasswordErrorLabel,
  saveRemoteGroup,
} from '../services/groupPersistence'
import {
  routeToHash,
  withDefaultGroupFields,
} from '../appState'
import { currentMonth } from '../lib/calendarUtils'
import { saveGroup } from '../services/localPersistence'
import { clearGroupSession } from '../lib/appSessionUtils'
import type { GroupState, Participant, SessionState } from '../groupTypes'
import { isActiveParticipant, normalizeNickname } from '../lib/participantUtils'

export function useProfileActions({
  group,
  session,
  participant,
  isOwner,
  leavePassword,
  persist,
  resetGroupScopedUi,
  saveSequenceRef,
  setGroup,
  setGroupNameDraft,
  setProfileError,
  setLeaveError,
  setLeavePassword,
  setSession,
  setSyncStatus,
}: {
  group: GroupState
  session: SessionState
  participant: Participant | undefined
  isOwner: boolean
  leavePassword: string
  persist: (next: GroupState, actorParticipantId?: string) => void
  resetGroupScopedUi: () => void
  saveSequenceRef: MutableRefObject<number>
  setGroup: Dispatch<SetStateAction<GroupState>>
  setGroupNameDraft: Dispatch<SetStateAction<string>>
  setProfileError: Dispatch<SetStateAction<string | null>>
  setLeaveError: Dispatch<SetStateAction<string | null>>
  setLeavePassword: Dispatch<SetStateAction<string>>
  setSession: Dispatch<SetStateAction<SessionState>>
  setSyncStatus: Dispatch<SetStateAction<'local' | 'loading' | 'synced' | 'syncing' | 'error'>>
}) {
  const renameSelf = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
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
    },
    [group, participant, persist, saveSequenceRef, session, setGroup, setGroupNameDraft, setProfileError, setSyncStatus],
  )

  const leaveGroup = useCallback(() => {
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
  }, [group, isOwner, leavePassword, participant, resetGroupScopedUi, session, setGroup, setLeaveError, setLeavePassword, setSession, setSyncStatus])

  return {
    renameSelf,
    leaveGroup,
  }
}
