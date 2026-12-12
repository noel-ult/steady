import { writeFile } from 'node:fs/promises'
import encodeQR from 'qr'

// Generate the demo slide asset locally. A QR never needs contact details or URL tokens.
const input = process.argv[2]
const url = URL.canParse(input) ? new URL(input) : undefined
if (!url || url.protocol !== 'https:' || url.href !== url.origin + '/') {
  console.error('Provide the HTTPS root of your Dokploy site, e.g. npm run qr -- https://your-host.example/')
  process.exit(1)
}

const qr = encodeQR(url.href, 'svg', { border: 4, optimize: true, ecc: 'quartile' })
  .replace('<path', '<rect width="100%" height="100%" fill="white"/><path')
await writeFile('steady-qr.svg', qr)
console.log('Wrote steady-qr.svg for ' + url.href)
