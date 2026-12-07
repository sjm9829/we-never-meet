import { ChevronDown, House, LogOut } from 'lucide-react'
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import type { Participant } from '../../groupTypes'

export function ProfileMenu({
  displayRoleLabel,
  isOwner,
  leaveError,
  leaveGroup,
  leavePassword,
  open,
  participant,
  profileError,
  renameSelf,
  setLeaveError,
  setLeavePassword,
  setLinkMenuOpen,
  setOpen,
  setProfileError,
  openOwnerLoginHome,
}: {
  displayRoleLabel: string
  isOwner: boolean
  leaveError: string | null
  leaveGroup: () => void
  leavePassword: string
  open: boolean
  participant: Participant
  profileError: string | null
  renameSelf: (event: FormEvent<HTMLFormElement>) => void
  setLeaveError: Dispatch<SetStateAction<string | null>>
  setLeavePassword: Dispatch<SetStateAction<string>>
  setLinkMenuOpen: Dispatch<SetStateAction<boolean>>
  setOpen: Dispatch<SetStateAction<boolean>>
  setProfileError: Dispatch<SetStateAction<string | null>>
  openOwnerLoginHome: () => void
}) {
  return (
    <details
      className="profile-menu"
      open={open}
      onToggle={(event) => {
        const isOpen = event.currentTarget.open
        setOpen(isOpen)
        if (isOpen) setLinkMenuOpen(false)
      }}
    >
      <summary>
        <span className="profile-menu-color" style={{ background: participant.color }} aria-hidden="true" />
        <strong>{participant.nickname}</strong>
        <small>{displayRoleLabel}</small>
        <ChevronDown size={14} aria-hidden="true" />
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
        <div className="profile-menu-footer">
          <button type="button" onClick={openOwnerLoginHome}>
            <House size={15} aria-hidden="true" />
            처음 화면으로
          </button>
        </div>
      </div>
    </details>
  )
}
