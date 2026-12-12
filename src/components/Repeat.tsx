import { Volume2 } from 'lucide-react'
export function Repeat({ label, onClick }: { label: string, onClick: () => void }) {
  return <button type="button" className="repeat" title={label} aria-label={label} onClick={() => onClick()}>
    <Volume2 aria-hidden="true" />
  </button>
}
