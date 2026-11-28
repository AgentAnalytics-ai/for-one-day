/**
 * Knock out cream/off-white Recraft backgrounds → true transparent PNGs,
 * then trim excess padding so marks read larger in the UI.
 */
const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const DIR = path.join(__dirname, '..', 'public', 'brand', 'icons')

/** Near cream / paper white from Recraft exports */
function shouldKnock(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const sat = max === 0 ? 0 : (max - min) / max
  // Bright, desaturated paper (keeps amber + navy)
  return lum >= 220 && sat <= 0.12
}

async function processFile(file) {
  const input = path.join(DIR, file)
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const px = Buffer.from(data)

  for (let i = 0; i < px.length; i += 4) {
    const r = px[i]
    const g = px[i + 1]
    const b = px[i + 2]
    if (shouldKnock(r, g, b)) {
      px[i + 3] = 0
    } else if (r > 200 && g > 195 && b > 185) {
      // Soft edge: partially cream anti-alias → fade alpha
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const t = Math.min(1, Math.max(0, (245 - lum) / 25))
      px[i + 3] = Math.round(px[i + 3] * t)
    }
  }

  const cleared = await sharp(px, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer()

  const tmp = input.replace(/\.png$/i, '.knock.png')
  // Trim transparent padding, keep a little breathing room
  await sharp(cleared)
    .trim({ threshold: 8 })
    .extend({ top: 8, bottom: 8, left: 8, right: 8, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(tmp)
  fs.renameSync(tmp, input)
}

async function main() {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.png') && !f.endsWith('.knock.png'))
  let ok = 0
  for (const f of files) {
    try {
      await processFile(f)
      ok += 1
      console.log('ok', f)
    } catch (err) {
      console.warn('skip', f, err.message)
    }
  }
  console.log(`Knocked out ${ok}/${files.length} icons`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
