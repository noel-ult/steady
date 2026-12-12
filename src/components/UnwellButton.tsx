import { HandHeart } from 'lucide-react'

export function UnwellButton({ label, onClick }: { label: string, onClick: () => void }) {
  return <button type="button" className="action help-button" onClick={onClick}>
    <HandHeart aria-hidden="true" /> {label}
  </button>
}
