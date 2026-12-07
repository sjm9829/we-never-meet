export function LedgerTabButton({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button type="button" role="tab" aria-selected={active} className={active ? 'tab active' : 'tab'} onClick={onClick}>
      <span>{label}</span>
    </button>
  )
}
