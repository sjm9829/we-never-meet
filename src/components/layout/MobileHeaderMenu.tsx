import { ClipboardList, CalendarPlus, Settings, Copy, Crown, House, Menu } from 'lucide-react'
import type { FormEvent } from 'react'
import type { Participant } from '../../groupTypes'
import type { SyncStatus } from '../../appState'
import { copiedLabel } from '../../appState'
import { SyncPill } from '../chrome/SyncPill'

export interface MobileHeaderMenuProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  participant: Participant
  displayRoleLabel: string
  syncStatus: SyncStatus
  isOwner: boolean
  canManageLedger: boolean
  canCopyMemberLink: boolean
  memberUrl: string
  ownerUrl: string
  copied: string | null
  profileError: string | null
  changeView: (view: 'schedule' | 'ledger' | 'manage') => void
  openMobileScheduleTool: (tool: 'specialDays' | 'meetups') => void
  renameSelf: (event: FormEvent<HTMLFormElement>) => void
  setProfileError: (error: string | null) => void
  copyLink: (label: string, url: string) => void
  openOwnerLoginHome: () => void
}

export function MobileHeaderMenu({
  open,
  onOpenChange,
  participant,
  displayRoleLabel,
  syncStatus,
  isOwner,
  canManageLedger,
  canCopyMemberLink,
  memberUrl,
  ownerUrl,
  copied,
  profileError,
  changeView,
  openMobileScheduleTool,
  renameSelf,
  setProfileError,
  copyLink,
  openOwnerLoginHome,
}: MobileHeaderMenuProps) {
  return (
    <details
      className="mobile-header-menu"
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onOpenChange(false)
      }}
    >
      <summary
        aria-controls="mobile-menu-popover"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={open ? '메뉴 닫기' : '메뉴 열기'}
      >
        <Menu size={20} />
        <span>메뉴</span>
      </summary>
      {open && (
        <button
          type="button"
          className="mobile-menu-scrim"
          aria-label="메뉴 닫기"
          onClick={() => onOpenChange(false)}
        />
      )}
      <div id="mobile-menu-popover" className="mobile-menu-popover">
        <section className="mobile-menu-identity" aria-label="내 입장 정보">
          <span className="mobile-member-dot" style={{ background: participant.color }} aria-hidden="true" />
          <span className="mobile-menu-person">
            <strong>{participant.nickname}</strong>
            <small className="mobile-role-badge">{displayRoleLabel}</small>
          </span>
          <SyncPill status={syncStatus} />
        </section>

        <section className="mobile-menu-group" aria-label="설정">
          <p className="mobile-menu-heading">설정</p>
          {isOwner && (
            <button type="button" onClick={() => changeView('manage')}>
              <Settings size={16} />
              모임 관리
            </button>
          )}
          {canManageLedger && (
            <details className="mobile-menu-section">
              <summary>
                <ClipboardList size={16} />
                관리 도구
              </summary>
              <div className="mobile-menu-tool-actions">
                <button type="button" onClick={() => openMobileScheduleTool('specialDays')}>
                  <CalendarPlus size={15} />
                  날짜 메모 관리
                </button>
                <button type="button" onClick={() => openMobileScheduleTool('meetups')}>
                  <ClipboardList size={15} />
                  모임 기록 관리
                </button>
              </div>
            </details>
          )}
          <details className="mobile-menu-section mobile-menu-profile-section">
            <summary>
              <Settings size={16} />
              내 정보
            </summary>
            <form className="mobile-menu-form mobile-menu-profile-form" onSubmit={renameSelf}>
              <label>
                닉네임
                <input
                  key={`mobile-${participant.id}`}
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
          </details>
        </section>

        {(canCopyMemberLink || isOwner) && (
          <section className="mobile-menu-group" aria-label="초대 및 링크">
            <p className="mobile-menu-heading">초대 및 링크</p>
            <details className="mobile-menu-section">
              <summary>
                <ClipboardList size={16} />
                입장 링크
              </summary>
              <div className="mobile-menu-link-actions">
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
          </section>
        )}

        <button type="button" className="mobile-menu-muted-action" onClick={openOwnerLoginHome}>
          <House size={16} />
          처음 화면으로
        </button>
      </div>
    </details>
  )
}

