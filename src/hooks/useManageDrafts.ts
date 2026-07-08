import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { participantPasswordErrorLabel } from '../services/groupPersistence'
import type { GroupState, Participant } from '../groupTypes'
import { isActiveParticipant, normalizeNickname } from '../lib/participantUtils'

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
type ResetStatus = 'saved' | 'saving' | 'error' | undefined

export function useManageDrafts({
  activeParticipants,
  group,
  onCreateParticipant,
  onResetParticipantPassword,
  onTransferOwner,
  selfParticipantId,
  treasurerParticipant,
}: {
  activeParticipants: Participant[]
  group: GroupState
  onCreateParticipant: (nickname: string, password: string) => Promise<void>
  onResetParticipantPassword: (participant: Participant, password: string) => Promise<void>
  onTransferOwner: (participant: Participant) => Promise<void>
  selfParticipantId: string
  treasurerParticipant?: Participant
}) {
  const [createDraft, setCreateDraft] = useState({ nickname: '', password: '' })
  const [createStatus, setCreateStatus] = useState<SaveStatus>('idle')
  const [createError, setCreateError] = useState<string | null>(null)
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({})
  const [resetStatus, setResetStatus] = useState<Record<string, ResetStatus>>({})
  const ownerTransferCandidates = useMemo(
    () => activeParticipants.filter((member) => member.id !== selfParticipantId),
    [activeParticipants, selfParticipantId],
  )
  const treasurerCandidates = ownerTransferCandidates
  const [ownerTransferDraft, setOwnerTransferDraft] = useState({
    participantId: ownerTransferCandidates[0]?.id ?? '',
  })
  const [treasurerDraftParticipantId, setTreasurerDraftParticipantId] = useState(
    treasurerParticipant?.id ?? treasurerCandidates[0]?.id ?? '',
  )
  const [ownerTransferStatus, setOwnerTransferStatus] = useState<SaveStatus>('idle')
  const [ownerTransferError, setOwnerTransferError] = useState<string | null>(null)
  const ownerTransferParticipantId = ownerTransferCandidates.some((member) => member.id === ownerTransferDraft.participantId)
    ? ownerTransferDraft.participantId
    : ownerTransferCandidates[0]?.id ?? ''
  const treasurerParticipantId = treasurerCandidates.some((member) => member.id === treasurerDraftParticipantId)
    ? treasurerDraftParticipantId
    : treasurerParticipant?.id && treasurerCandidates.some((member) => member.id === treasurerParticipant.id)
      ? treasurerParticipant.id
      : treasurerCandidates[0]?.id ?? ''
  const selectedTreasurerCandidate = treasurerCandidates.find((member) => member.id === treasurerParticipantId)
  const selectedTreasurerIsCurrent = Boolean(
    selectedTreasurerCandidate && selectedTreasurerCandidate.id === treasurerParticipant?.id,
  )

  async function submitCreateParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nickname = createDraft.nickname.trim()
    const password = createDraft.password
    const nicknameKey = normalizeNickname(nickname)
    if (!nickname || password.trim().length < 4) {
      setCreateStatus('error')
      setCreateError('닉네임과 4자 이상 비밀번호를 입력해주세요.')
      return
    }
    if (group.participants.some((member) => isActiveParticipant(member) && normalizeNickname(member.nickname) === nicknameKey)) {
      setCreateStatus('error')
      setCreateError('이미 사용 중인 닉네임입니다.')
      return
    }
    if (group.blockedNicknameKeys.includes(nicknameKey)) {
      setCreateStatus('error')
      setCreateError('제외된 닉네임은 다시 추가할 수 없습니다.')
      return
    }

    setCreateStatus('saving')
    setCreateError(null)
    try {
      await onCreateParticipant(nickname, password)
      setCreateDraft({ nickname: '', password: '' })
      setCreateStatus('saved')
    } catch (error) {
      console.error(error)
      setCreateStatus('error')
      const message = error instanceof Error ? error.message : String(error)
      setCreateError(message.includes('nickname already in use') ? '이미 사용 중인 닉네임입니다.' : participantPasswordErrorLabel(error))
    }
  }

  async function submitPasswordReset(event: FormEvent<HTMLFormElement>, member: Participant) {
    event.preventDefault()
    const password = passwordDrafts[member.id]?.trim() ?? ''
    if (password.length < 4) {
      setResetStatus((status) => ({ ...status, [member.id]: 'error' }))
      return
    }

    setResetStatus((status) => ({ ...status, [member.id]: 'saving' }))
    try {
      await onResetParticipantPassword(member, password)
      setPasswordDrafts((drafts) => ({ ...drafts, [member.id]: '' }))
      setResetStatus((status) => ({ ...status, [member.id]: 'saved' }))
    } catch (error) {
      console.error(error)
      setResetStatus((status) => ({ ...status, [member.id]: 'error' }))
    }
  }

  async function submitOwnerTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const targetParticipant = activeParticipants.find((member) => member.id === ownerTransferParticipantId)
    if (!targetParticipant) {
      setOwnerTransferStatus('error')
      setOwnerTransferError('넘겨받을 멤버를 선택해주세요.')
      return
    }
    const confirmed = window.confirm(
      [
        `${targetParticipant.nickname}님에게 모임장 권한을 넘길까요?`,
        '현재 모임장 링크는 즉시 무효화되고, 이후에는 새 모임장이 자기 닉네임 비밀번호로 로그인합니다.',
      ].join('\n'),
    )
    if (!confirmed) return

    setOwnerTransferStatus('saving')
    setOwnerTransferError(null)
    try {
      await onTransferOwner(targetParticipant)
      setOwnerTransferDraft({ participantId: '' })
      setOwnerTransferStatus('saved')
    } catch (error) {
      console.error(error)
      setOwnerTransferStatus('error')
      setOwnerTransferError(participantPasswordErrorLabel(error))
    }
  }

  function changeCreateDraft(field: 'nickname' | 'password', value: string) {
    setCreateDraft((draft) => ({ ...draft, [field]: value }))
    setCreateStatus('idle')
    setCreateError(null)
  }

  function changePasswordDraft(participantId: string, password: string) {
    setPasswordDrafts((drafts) => ({ ...drafts, [participantId]: password }))
    setResetStatus((status) => ({ ...status, [participantId]: undefined }))
  }

  function changeOwnerTransferParticipant(participantId: string) {
    setOwnerTransferDraft((draft) => ({ ...draft, participantId }))
    setOwnerTransferStatus('idle')
    setOwnerTransferError(null)
  }

  return {
    changeCreateDraft,
    changeOwnerTransferParticipant,
    changePasswordDraft,
    createDraft,
    createError,
    createStatus,
    ownerTransferCandidates,
    ownerTransferError,
    ownerTransferParticipantId,
    ownerTransferStatus,
    passwordDrafts,
    resetStatus,
    selectedTreasurerCandidate,
    selectedTreasurerIsCurrent,
    setTreasurerDraftParticipantId,
    submitCreateParticipant,
    submitOwnerTransfer,
    submitPasswordReset,
    treasurerCandidates,
    treasurerParticipantId,
  }
}
