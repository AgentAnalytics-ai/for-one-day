/**
 * Copy Recraft exports from Cursor assets → public/brand/icons with noun names.
 */
const fs = require('fs')
const path = require('path')

const SRC = path.join(
  process.env.USERPROFILE || '',
  '.cursor',
  'projects',
  'c-Users-grant-Projects-for-one-day',
  'assets'
)
const DEST = path.join(__dirname, '..', 'public', 'brand', 'icons')

/** First match wins — order = preference when duplicates exist. */
const RULES = [
  ['home', /house-for--kitchen-wall-hom/],
  ['basket', /grocery-basket/],
  ['week', /seven-day-week-plan/],
  ['week-alt', /week-plan--a-rounded-rectan(?!.*__1_)/],
  ['week-bars', /week-plan--a-rounded-rectan__1_/],
  ['plate', /dinner-plate-for-meals/],
  ['plate-cutlery', /dinner-plate-with-cutlery---128/],
  ['plate-cutlery-alt', /dinner-plate-with-cutlery--__1_/],
  ['gear', /settings-gear/],
  ['mic', /microphone-for-voice/],
  ['spark', /spark-for-ask/],
  ['fridge', /refrigerator-for-cook/],
  ['bell', /notification-bell--a-classi-a83/],
  ['bell-alt', /notification-bell--a-classi__1_/],
  ['bell-remind', /bell-for-an-optional-remind/],
  ['lock', /padlock-for-keep/],
  ['check', /checkmark-for-bought/],
  ['flame', /flame-for-cooking-now/],
  ['flame-alt', /cooking-flame--a-classic-fl-7a52/],
  ['flame-alt2', /cooking-flame--a-classic-fl__1_/],
  ['calendar', /calendar-sh-53a55/],
  ['key', /key-for-account/],
  ['photo', /photo-for-wall-memories/],
  ['household', /household---family-invite/],
  ['pass', /pass---dismiss-idea/],
  ['dismiss', /dismiss--a-clean--symmetric--6acb/],
  ['dismiss-alt', /dismiss--a-clean--symmetric-__1_/],
  ['list', /store-run-shopping-list/],
  ['lockup', /horizontal-header-lockup/],
  ['avatar', /circular-profile-avatar-module--use-the-logo/],
  ['avatar-alt', /circular-profile-avatar-module--use-the-geome/],
  ['app-icon', /use-the-logo-mark-from-the-reference/],
  ['settings-card', /modular-saas-card-for-a-kitchen.*settings|flat-modular-saas-card/i],
  ['empty-home', /empty-state-card-for-a-kitchen/],
]

fs.mkdirSync(DEST, { recursive: true })
const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.png'))
const used = new Set()
const report = []

for (const [name, re] of RULES) {
  const hit = files.find((f) => re.test(f) && !used.has(f))
  if (!hit) {
    report.push(`MISS  ${name}`)
    continue
  }
  used.add(hit)
  fs.copyFileSync(path.join(SRC, hit), path.join(DEST, `${name}.png`))
  report.push(`OK    ${name} ← ${hit.slice(-48)}`)
}

console.log(report.join('\n'))
console.log(`\n${report.filter((l) => l.startsWith('OK')).length} icons → ${DEST}`)
