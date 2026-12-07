import type { ReactNode } from 'react'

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
  icon?: ReactNode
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
