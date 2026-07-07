import {
  CheckCircle2,
  Copy,
  Crown,
  KeyRound,
  LockKeyhole,
  ReceiptText,
  RefreshCw,
  UserMinus,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { participantPasswordErrorLabel } from '../groupPersistence'
import type { GroupState, Participant } from '../groupTypes'
import { Metric } from './viewShared'
import { groupCodeLabel, isActiveParticipant, normalizeNickname, useMobileLayout } from './viewUtils'

type ManageViewProps = {
  copied: string | null
  group: GroupState
  activeParticipants: Participant[]
  groupNameDraft: string
  onChangeGroupNameDraft: (name: string) => void
  onAssignTreasurer: (participant: Participant) => void
  onClearTreasurer: () => void
  onCopyGroupCode: () => void
  onCreateParticipant: (nickname: string, password: string) => Promise<void>
  onRemoveParticipant: (participant: Participant) => void
  onResetParticipantPassword: (participant: Participant, password: string) => Promise<void>
  onRenameGroup: (event: FormEvent<HTMLFormElement>) => void
  onRotateOwnerLink: () => void
  onTransferOwner: (participant: Participant) => Promise<void>
  onUpdateShareSetting: (field: keyof GroupState['settings'], checked: boolean) => void
  selfParticipantId: string
  treasurerParticipant?: Participant
}

function ManageView({
  copied,
  group,
  activeParticipants,
  groupNameDraft,
  onChangeGroupNameDraft,
  onAssignTreasurer,
  onClearTreasurer,
  onCopyGroupCode,
  onCreateParticipant,
  onRemoveParticipant,
  onResetParticipantPassword,
  onRenameGroup,
  onRotateOwnerLink,
  onTransferOwner,
  onUpdateShareSetting,
  selfParticipantId,
  treasurerParticipant,
}: ManageViewProps) {
  const mobileSectionOpen = useMobileLayout() ? undefined : true
  const treasurerModeLabel = treasurerParticipant ? '분리' : '통합'
  const treasurerModeCaption = treasurerParticipant ? `${treasurerParticipant.nickname} 담당` : '모임장이 총무도 함께 담당'
  const [createDraft, setCreateDraft] = useState({ nickname: '', password: '' })
  const [createStatus, setCreateStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [createError, setCreateError] = useState<string | null>(null)
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({})
  const [resetStatus, setResetStatus] = useState<Record<string, 'saved' | 'saving' | 'error' | undefined>>({})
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
  const [ownerTransferStatus, setOwnerTransferStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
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
      if (message.includes('nickname already in use')) {
        setCreateError('이미 사용 중인 닉네임입니다.')
      } else {
        setCreateError(participantPasswordErrorLabel(error))
      }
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

  return (
    <div className="screen-stack management-stack">
      <section className="metric-grid">
        <Metric icon={<Crown size={19} />} label="권한" value="모임장" caption="방 설정과 멤버 관리" />
        <Metric icon={<LockKeyhole size={19} />} label="총무" value={treasurerModeLabel} caption={treasurerModeCaption} />
        <Metric icon={<UsersRound size={19} />} label="멤버" value={`${activeParticipants.length}명`} caption="현재 입장 가능" />
      </section>
      <section className="mobile-compact-summary" aria-label="관리 요약">
        <span>모임장</span>
        <span>총무 {treasurerModeLabel}</span>
        <span>멤버 {activeParticipants.length}명</span>
      </section>

      <section className="records-layout management-layout">
        <details className="panel mobile-management-section group-settings-section" open={mobileSectionOpen}>
          <summary>
            <span>모임 설정</span>
            <small>이름/공유 권한</small>
          </summary>
          <div className="panel-header">
            <div>
              <h3>모임 설정</h3>
            </div>
          </div>
          <form className="manage-form" onSubmit={onRenameGroup}>
            <label>
              모임 이름
              <input value={groupNameDraft} onChange={(event) => onChangeGroupNameDraft(event.currentTarget.value)} />
            </label>
            <button type="submit" className="primary-action">
              <CheckCircle2 size={16} />
              이름 변경
            </button>
          </form>
          <div className="settings-list">
            <div className="group-code-card">
              <span>모임 코드</span>
              <strong>{groupCodeLabel(group.shareId)}</strong>
              <em>모임장 로그인에 쓰는 코드입니다.</em>
              <button type="button" className="secondary-action" onClick={onCopyGroupCode}>
                <Copy size={15} />
                코드 복사
              </button>
              {copied === 'groupCode' && <small>모임 코드가 클립보드에 복사됐습니다.</small>}
            </div>
            <div className="share-settings-card">
              <label className="checkbox-control">
                <input
                  type="checkbox"
                  checked={group.settings.canTreasurerCopyMemberLink}
                  onChange={(event) => onUpdateShareSetting('canTreasurerCopyMemberLink', event.currentTarget.checked)}
                />
                총무가 멤버 링크를 복사할 수 있음
              </label>
              <label className="checkbox-control">
                <input
                  type="checkbox"
                  checked={group.settings.canMembersCopyMemberLink}
                  onChange={(event) => onUpdateShareSetting('canMembersCopyMemberLink', event.currentTarget.checked)}
                />
                멤버가 멤버 링크를 복사할 수 있음
              </label>
            </div>
          </div>
        </details>

        <details className="panel mobile-management-section permission-management-section" open={mobileSectionOpen}>
          <summary>
            <span>권한 관리</span>
            <small>모임장 이전/총무</small>
          </summary>
          <div className="panel-header">
            <div>
              <h3>권한 관리</h3>
            </div>
          </div>
          <div className="permission-management-list">
            <form className="owner-transfer-card" onSubmit={submitOwnerTransfer}>
              <div className="permission-card-title">
                <span>모임장 이전</span>
              </div>
              <div className="permission-card-summary">
                <strong>다른 멤버에게 권한 넘기기</strong>
              </div>
              <div className="permission-card-control-row">
                <select
                  aria-label="새 모임장"
                  value={ownerTransferParticipantId}
                  onChange={(event) => {
                    setOwnerTransferDraft((draft) => ({ ...draft, participantId: event.currentTarget.value }))
                    setOwnerTransferStatus('idle')
                    setOwnerTransferError(null)
                  }}
                >
                  {ownerTransferCandidates.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.nickname}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="danger-action owner-transfer-action"
                  disabled={
                    ownerTransferCandidates.length === 0 ||
                    !ownerTransferParticipantId ||
                    ownerTransferStatus === 'saving'
                  }
                >
                  <Crown size={16} />
                  넘기기
                </button>
              </div>
              {(ownerTransferStatus === 'saved' || ownerTransferError) && (
                <small className={ownerTransferError ? 'form-error' : undefined}>
                  {ownerTransferError ?? '모임장 권한을 넘겼습니다.'}
                </small>
              )}
            </form>

            <div className="treasurer-permission-card">
              <div className="permission-card-title">
                <span>총무 지정/해제</span>
              </div>
              <div className="permission-card-summary">
                <strong>{treasurerParticipant ? `${treasurerParticipant.nickname}님이 총무입니다` : '현재 총무가 없습니다'}</strong>
              </div>
              <div className="permission-card-control-row">
                <select
                  aria-label="총무로 지정하거나 해제할 멤버"
                  value={treasurerParticipantId}
                  onChange={(event) => setTreasurerDraftParticipantId(event.currentTarget.value)}
                  disabled={treasurerCandidates.length === 0}
                >
                  {treasurerCandidates.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.nickname}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={selectedTreasurerIsCurrent ? 'danger-action text-danger-action' : 'secondary-action'}
                  disabled={selectedTreasurerIsCurrent ? !treasurerParticipant : !selectedTreasurerCandidate}
                  onClick={() => {
                    if (selectedTreasurerIsCurrent) {
                      onClearTreasurer()
                      return
                    }
                    if (selectedTreasurerCandidate) onAssignTreasurer(selectedTreasurerCandidate)
                  }}
                >
                  {selectedTreasurerIsCurrent ? <X size={15} /> : <ReceiptText size={16} />}
                  {selectedTreasurerIsCurrent ? '해제' : '지정'}
                </button>
              </div>
            </div>
          </div>
          <section className="advanced-recovery-panel">
            <div className="advanced-recovery-heading">
              <span>모임장 링크 재발급</span>
            </div>
            <div className="advanced-recovery-actions">
              <p>모임장 링크가 외부에 노출됐거나 더 이상 안전하지 않을 때만 사용하세요.</p>
              <button type="button" className="danger-action owner-rotate-action" onClick={onRotateOwnerLink}>
                <RefreshCw size={16} />
                모임장 링크 재발급
              </button>
            </div>
          </section>
        </details>

        <details className="panel mobile-management-section member-management-section" open={mobileSectionOpen}>
          <summary>
            <span>멤버 관리</span>
            <small>{group.participants.length}명</small>
          </summary>
          <div className="panel-header">
            <div>
              <h3>멤버 관리</h3>
            </div>
          </div>
          <form className="member-create-form" onSubmit={submitCreateParticipant}>
            <label>
              닉네임
              <input
                name="nickname"
                maxLength={20}
                placeholder="예: 멤버 A"
                value={createDraft.nickname}
                onChange={(event) => {
                  const nickname = event.currentTarget.value
                  setCreateDraft((draft) => ({ ...draft, nickname }))
                  setCreateStatus('idle')
                  setCreateError(null)
                }}
              />
            </label>
            <label>
              초기 비밀번호
              <input
                name="password"
                type="password"
                minLength={4}
                placeholder="4자 이상"
                value={createDraft.password}
                onChange={(event) => {
                  const password = event.currentTarget.value
                  setCreateDraft((draft) => ({ ...draft, password }))
                  setCreateStatus('idle')
                  setCreateError(null)
                }}
              />
            </label>
            <button
              type="submit"
              className="primary-action"
              disabled={!createDraft.nickname.trim() || createDraft.password.trim().length < 4 || createStatus === 'saving'}
            >
              <UserPlus size={16} />
              멤버 추가
            </button>
            {createStatus === 'saved' && <small>멤버가 추가됐습니다.</small>}
            {createError && <small className="form-error">{createError}</small>}
          </form>
          <div className="member-management-list">
            {group.participants.map((member) => {
              const isLeft = !isActiveParticipant(member)
              return (
                <article key={member.id} className={isLeft ? 'is-left-member' : undefined}>
                  <div className="member-management-summary">
                    <span className="member-management-name">
                      <i style={{ background: member.color }} aria-hidden="true" />
                      <strong title={member.nickname}>{member.nickname}</strong>
                    </span>
                    <span className="member-management-role-list">
                      {member.id === selfParticipantId && <small>모임장</small>}
                      {member.id === treasurerParticipant?.id && <small>총무</small>}
                      {isLeft && <small>{member.removalType === 'removed' ? '제외됨' : '탈퇴'}</small>}
                    </span>
                  </div>
                  {!isLeft && (
                    <form className="password-reset-form" onSubmit={(event) => submitPasswordReset(event, member)}>
                      <input
                        type="password"
                        minLength={4}
                        placeholder="새 비밀번호"
                        value={passwordDrafts[member.id] ?? ''}
                        onChange={(event) => {
                          const password = event.currentTarget.value
                          setPasswordDrafts((drafts) => ({ ...drafts, [member.id]: password }))
                          setResetStatus((status) => ({ ...status, [member.id]: undefined }))
                        }}
                      />
                      <button
                        type="submit"
                        className="secondary-action"
                        disabled={(passwordDrafts[member.id]?.trim().length ?? 0) < 4 || resetStatus[member.id] === 'saving'}
                      >
                        <KeyRound size={15} />
                        초기화
                      </button>
                      {resetStatus[member.id] === 'saved' && <small>변경됨</small>}
                      {resetStatus[member.id] === 'error' && <small className="form-error">4자 이상 입력</small>}
                    </form>
                  )}
                  <div className="member-management-actions">
                    <button
                      type="button"
                      className="danger-action text-danger-action"
                      disabled={member.id === selfParticipantId || isLeft}
                      onClick={() => onRemoveParticipant(member)}
                    >
                      <UserMinus size={15} />
                      강퇴
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </details>
      </section>
    </div>
  )
}

export default ManageView
