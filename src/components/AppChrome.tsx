import { Copy, Crown, DoorOpen, ShieldAlert } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { copiedLabel } from '../appState'

export function ConfirmActionDialog({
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

export function OwnerAccessNotice({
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

export function NavButton({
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

export function InvalidInviteScreen() {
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

export function LoadingInviteScreen() {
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

export function LeaveHomeConfirmDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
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
          <button type="button" className="secondary-action" onClick={onCancel}>
            머무르기
          </button>
          <button type="button" className="danger-action text-danger-action" onClick={onConfirm}>
            나가기
          </button>
        </div>
      </section>
    </div>
  )
}

export function ParticipantEntryScreen({
  roleLabelText,
  groupName,
  entryError,
  onSubmit,
}: {
  roleLabelText: string
  groupName: string
  entryError: string | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <main className="landing-shell">
      <section className="landing-panel narrow">
        <p className="eyebrow">{roleLabelText} 입장</p>
        <h1>{groupName}</h1>
        <form onSubmit={onSubmit} className="nickname-form">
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
