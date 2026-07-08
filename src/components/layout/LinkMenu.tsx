import { ClipboardList, Copy, Crown } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import { copiedLabel } from '../../appState'

export function LinkMenu({
  canCopyMemberLink,
  copied,
  copyLink,
  isOwner,
  memberUrl,
  open,
  ownerUrl,
  setOpen,
  setProfileMenuOpen,
}: {
  canCopyMemberLink: boolean
  copied: string | null
  copyLink: (label: string, url: string) => void | Promise<void>
  isOwner: boolean
  memberUrl: string
  open: boolean
  ownerUrl: string
  setOpen: Dispatch<SetStateAction<boolean>>
  setProfileMenuOpen: Dispatch<SetStateAction<boolean>>
}) {
  if (!canCopyMemberLink && !isOwner) return null

  return (
    <details
      className="link-menu"
      open={open}
      onToggle={(event) => {
        const isOpen = event.currentTarget.open
        setOpen(isOpen)
        if (isOpen) setProfileMenuOpen(false)
      }}
    >
      <summary>
        <ClipboardList size={16} />
        입장 링크
      </summary>
      <div className="link-menu-popover">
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
  )
}
