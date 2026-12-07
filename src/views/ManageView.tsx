import {
  CheckCircle2,
  Copy,
  Crown,
  KeyRound,
  Landmark,
  ReceiptText,
  RefreshCw,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { GroupState, Participant, PaymentGuide } from '../groupTypes'
import { groupCodeLabel, isActiveParticipant } from '../lib/participantUtils'
import { useMobileLayout } from '../hooks/useMobileLayout'
import { useManageDrafts } from '../hooks/useManageDrafts'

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
  onUpdatePaymentGuide: (paymentGuide: PaymentGuide) => void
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
  onUpdatePaymentGuide,
  onUpdateShareSetting,
  selfParticipantId,
  treasurerParticipant,
}: ManageViewProps) {
  const mobileSectionOpen = useMobileLayout() ? undefined : true
  const [paymentGuideStatus, setPaymentGuideStatus] = useState<'idle' | 'saved'>('idle')
  const [resettingMemberId, setResettingMemberId] = useState<string | null>(null)
  const leftParticipants = group.participants.filter((member) => !isActiveParticipant(member))
  const {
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
  } = useManageDrafts({
    activeParticipants,
    group,
    onCreateParticipant,
    onResetParticipantPassword,
    onTransferOwner,
    selfParticipantId,
    treasurerParticipant,
  })

  function submitPaymentGuide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onUpdatePaymentGuide({
      bankName: String(data.get('bankName') ?? '').trim(),
      accountNumber: String(data.get('accountNumber') ?? '').trim(),
      accountHolder: String(data.get('accountHolder') ?? '').trim(),
      memo: String(data.get('memo') ?? '').trim(),
    })
    setPaymentGuideStatus('saved')
  }

  return (
    <div className="screen-stack management-stack">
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
          <form
            className="payment-guide-form"
            key={JSON.stringify(group.paymentGuide)}
            onSubmit={submitPaymentGuide}
            onChange={() => setPaymentGuideStatus('idle')}
          >
            <div className="section-title payment-guide-title">
              <Landmark size={17} />
              <h4>납부 안내</h4>
            </div>
            <label>
              은행
              <input name="bankName" placeholder="예: 카카오뱅크" defaultValue={group.paymentGuide.bankName} />
            </label>
            <label>
              계좌번호
              <input name="accountNumber" placeholder="계좌번호" defaultValue={group.paymentGuide.accountNumber} />
            </label>
            <label>
              예금주
              <input name="accountHolder" placeholder="예금주" defaultValue={group.paymentGuide.accountHolder} />
            </label>
            <label className="payment-guide-memo-field">
              안내 문구
              <input name="memo" placeholder="예: 입금자명은 닉네임으로 적어주세요." defaultValue={group.paymentGuide.memo} />
            </label>
            <button type="submit" className="secondary-action">
              <CheckCircle2 size={16} />
              안내 저장
            </button>
            {paymentGuideStatus === 'saved' && <small className="payment-guide-status">납부 안내를 저장했습니다.</small>}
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
	                    changeOwnerTransferParticipant(event.currentTarget.value)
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
	                  changeCreateDraft('nickname', event.currentTarget.value)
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
	                  changeCreateDraft('password', event.currentTarget.value)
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
            {activeParticipants.map((member) => {
              const isResetting = resettingMemberId === member.id
              return (
                <article key={member.id} className={isResetting ? 'is-resetting' : undefined}>
                  <div className="member-management-row-top">
                    <div className="member-management-summary">
                      <span className="member-management-name">
                        <i style={{ background: member.color }} aria-hidden="true" />
                        <strong title={member.nickname}>{member.nickname}</strong>
                      </span>
                      <span className="member-management-role-list">
                        {member.id === selfParticipantId && <small>모임장</small>}
                        {member.id === treasurerParticipant?.id && <small>총무</small>}
                      </span>
                    </div>
                    <div className="member-management-actions">
                      <button
                        type="button"
                        className="ghost-action"
                        aria-expanded={isResetting}
                        onClick={() => setResettingMemberId(isResetting ? null : member.id)}
                      >
                        <KeyRound size={14} />
                        {isResetting ? '닫기' : '비밀번호 변경'}
                      </button>
                      {member.id !== selfParticipantId && (
                        <button
                          type="button"
                          className="ghost-action is-danger"
                          onClick={() => onRemoveParticipant(member)}
                        >
                          <UserMinus size={14} />
                          강퇴
                        </button>
                      )}
                    </div>
                  </div>
                  {isResetting && (
                    <form
                      className="password-reset-form inline-reset-form"
                      onSubmit={async (event) => {
                        await submitPasswordReset(event, member)
                      }}
                    >
                      <input
                        type="password"
                        minLength={4}
                        placeholder="새 비밀번호 (4자 이상)"
                        value={passwordDrafts[member.id] ?? ''}
                        onChange={(event) => {
                          changePasswordDraft(member.id, event.currentTarget.value)
                        }}
                      />
                      <button
                        type="submit"
                        className="secondary-action"
                        disabled={(passwordDrafts[member.id]?.trim().length ?? 0) < 4 || resetStatus[member.id] === 'saving'}
                      >
                        저장
                      </button>
                      {resetStatus[member.id] === 'saved' && <small>변경됨</small>}
                      {resetStatus[member.id] === 'error' && <small className="form-error">4자 이상 입력</small>}
                    </form>
                  )}
                </article>
              )
            })}
          </div>
          {leftParticipants.length > 0 && (
            <details className="left-members-details">
              <summary>제외·탈퇴 멤버 {leftParticipants.length}명</summary>
              <div className="member-management-list left-members-list">
                {leftParticipants.map((member) => (
                  <article key={member.id} className="is-left-member">
                    <div className="member-management-row-top">
                      <div className="member-management-summary">
                        <span className="member-management-name">
                          <i style={{ background: member.color }} aria-hidden="true" />
                          <strong title={member.nickname}>{member.nickname}</strong>
                        </span>
                        <span className="member-management-role-list">
                          <small>{member.removalType === 'removed' ? '제외됨' : '탈퇴'}</small>
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </details>
          )}
        </details>
      </section>
    </div>
  )
}

export default ManageView
