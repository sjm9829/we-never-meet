import { Copy, Crown, ShieldAlert } from 'lucide-react'
import { copiedLabel } from '../../appState'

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
