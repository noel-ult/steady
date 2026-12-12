import type { SeatedMove } from '../session/seated'
import './SeatedMotion.css'

function Foot({ toes }: { toes: boolean }) {
  return <>
    <path d="M36 158H324" />
    <path d={toes ? 'M88 158h36' : 'M206 158h44'} stroke="var(--anchor, var(--lift))" strokeWidth="7" />
    <g className="moving-foot">
      <g className="lower-leg">
        <path fill="var(--paper)" d="M90 40h57l-3 63-53 11Z" />
        <path stroke="var(--cloth)" strokeWidth="6" d="M94 63h49" />
        <path fill="var(--cloth)" d="M76-50h84l-5 100H79Z" />
        <path d="M83 37h69M97-46l2 80" strokeWidth="3" />
      </g>
      <path fill="var(--shoe)" d="M76 143q-6-22 2-52 2-11 11-5c14 13 35 11 45-2l7-9q5-6 11-2l48 29c18 11 41 8 61 16q12 5 14 20l-16 11H92Z" />
      <path fill="var(--cloth)" d="M76 107c29 4 42 17 52 35H76q-3-19 0-35Z" />
      <path d="M148 114l16-22m0 30 16-21m1 26 15-17" stroke="var(--laces, var(--paper))" strokeWidth="6" />
      <path d="M221 111q-7 9-6 25" strokeWidth="3" />
      <path fill="var(--paper)" d="M75 135c79 5 147 6 198-2q6-1 4 6c-3 9-13 15-29 19H93l-17-6q-5-3-4-12 0-5 3-5Z" />
    </g>
    <g transform={toes ? 'translate(318 104)' : 'translate(37 104)'}>
      <circle r="27" fill="var(--lift)" stroke="none" />
      <path d="M0 14v-28m-12 12 12-12 12 12" strokeWidth="6" />
    </g>
  </>
}

function Hands() {
  return <>
    <g fill="var(--skin)">
      <path d="M61 162c0-12-13-19-21-33L17 92Q12 82 20 78q7-4 15 4l18 19-9-58q-1-10 8-12 10-2 12 9l7 34-1-48q0-10 10-10t10 11l2 47 6-36q2-11 12-9 9 2 7 13l-5 39 10-24q4-10 13-7 9 3 6 13l-11 39c-2 26-5 33-15 46l-1 14Z" />
      <path d="M250 162c0-21-19-20-24-48l-3-22q-1-15 12-20l72-8 22 25-4 27c-3 18-16 24-16 46Z" />
      <rect x="231" y="44" width="26" height="54" rx="13" />
      <rect x="257" y="39" width="26" height="58" rx="13" />
      <rect x="283" y="46" width="24" height="55" rx="12" />
      <rect x="307" y="62" width="22" height="43" rx="11" />
      <path d="M239 65h10m16-6h10m16 7h8m15 13h7" strokeWidth="3" stroke="var(--crease)" />
      <path d="M226 110q-6-25 8-31l30-12q12-4 16 7t-8 17l-13 7q12 10 13 24" />
    </g>
    <path d="M53 101q19 2 23 23m1-28q13-8 31-6m-50-36 5-1m15-10h6m19 7 6 1m137 28 2 5m32 43q11 1 21-5"
      strokeWidth="3" stroke="var(--crease)" />
    <path fill="var(--cloth)" d="M53 196v-38h69v38m119 0v-38h76v38" />
    <path strokeWidth="6" d="M158 92h43m-12-12 12 12-12 12m-19 0-12-12 12-12" />
  </>
}

export function SeatedMotion({ movement, animate = false }: {
  movement: SeatedMove
  animate?: boolean
}) {
  return (
    <svg viewBox="0 0 360 188" className="seated-motion" data-movement={movement} data-animate={animate}
      aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="4"
      strokeLinecap="round" strokeLinejoin="round">
      {movement === 'hands' ? <Hands /> : <Foot toes={movement === 'toes'} />}
    </svg>
  )
}
