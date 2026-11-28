const sharp = require('sharp')
const fs = require('fs')
const path = require('path')

const dir = path.join(__dirname, '..', 'public', 'brand')
const creamSvg = fs.readFileSync(path.join(dir, 'for-one-day-mark-recraft.svg'))

const transparentSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <g transform="translate(512 512) scale(14) translate(-24 -16)">
    <circle cx="24" cy="16" r="5" fill="#D97706"/>
    <path d="M10 20.5h28" stroke="#102A43" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <path d="M14 24h20" stroke="#102A43" stroke-opacity="0.55" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  </g>
</svg>`)

async function main() {
  await sharp(creamSvg).png().toFile(path.join(dir, 'for-one-day-mark-1024.png'))
  await sharp(creamSvg).resize(512, 512).png().toFile(path.join(dir, 'for-one-day-mark-512.png'))
  await sharp(transparentSvg).png().toFile(path.join(dir, 'for-one-day-mark-transparent-1024.png'))
  console.log('Exported:', fs.readdirSync(dir).join(', '))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
