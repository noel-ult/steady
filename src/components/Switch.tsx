export function Switch({ label, checked, onToggle, describedBy }: {
  label: string, checked: boolean, onToggle: () => void, describedBy?: string
}) {
  return (
    <button type="button" role="switch" className="switch-row" aria-checked={checked}
      aria-describedby={describedBy} onClick={onToggle}>
      {label}
      <span className="switch" aria-hidden="true" />
    </button>
  )
}
