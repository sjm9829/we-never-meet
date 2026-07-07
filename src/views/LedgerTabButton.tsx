import type { ReactNode } from 'react'

export function LedgerTabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button type="button" role="tab" aria-selected={active} className={active ? 'tab active' : 'tab'} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}
