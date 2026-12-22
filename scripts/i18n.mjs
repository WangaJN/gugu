// Translation helper for Tshivenda.
//
//   node scripts/i18n.mjs report          -> coverage + translations/ve-todo.csv
//   node scripts/i18n.mjs import <file>   -> copy filled-in CSV rows into ve/patient.json
//
// CSV columns: key, english, tshivenda. Only rows with a Tshivenda value
// are imported. Placeholders like {{name}} must be kept.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const EN = 'src/i18n/locales/en/patient.json'
const VE = 'src/i18n/locales/ve/patient.json'

function flatten(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(value)]],
  )
}

function setDeep(obj, path, value) {
  const parts = path.split('.')
  let node = obj
  for (const part of parts.slice(0, -1)) node = node[part] ??= {}
  node[parts.at(-1)] = value
}

const csvCell = (text) => `"${String(text).replace(/"/g, '""')}"`

// Minimal CSV parser (handles quotes, commas and newlines inside quotes).
function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const placeholders = (text) => (text.match(/\{\{\w+\}\}/g) ?? []).sort().join(',')

const en = JSON.parse(readFileSync(EN, 'utf8'))
const ve = JSON.parse(readFileSync(VE, 'utf8'))
const enEntries = flatten(en)
const veMap = new Map(flatten(ve))
const [command, file] = process.argv.slice(2)

if (command === 'report') {
  const missing = enEntries.filter(([key]) => !veMap.has(key))
  const done = enEntries.length - missing.length
  console.log(`Tshivenda: ${done}/${enEntries.length} texts translated (${Math.round((done / enEntries.length) * 100)}%)`)
  mkdirSync('translations', { recursive: true })
  const lines = ['key,english,tshivenda', ...missing.map(([key, text]) => `${csvCell(key)},${csvCell(text)},""`)]
  writeFileSync('translations/ve-todo.csv', lines.join('\n') + '\n')
  console.log(`Wrote translations/ve-todo.csv with ${missing.length} rows to translate.`)
} else if (command === 'import' && file) {
  const enMap = new Map(enEntries)
  const [header, ...rows] = parseCsv(readFileSync(file, 'utf8'))
  if (header.join(',').toLowerCase() !== 'key,english,tshivenda') {
    console.error('Expected columns: key,english,tshivenda')
    process.exit(1)
  }
  let imported = 0
  for (const [key, , tshivenda] of rows) {
    const text = (tshivenda ?? '').trim()
    if (!text) continue
    if (!enMap.has(key)) { console.warn(`Skipped unknown key: ${key}`); continue }
    if (placeholders(text) !== placeholders(enMap.get(key))) {
      console.warn(`Skipped ${key}: placeholders must match ${placeholders(enMap.get(key)) || '(none)'}`)
      continue
    }
    setDeep(ve, key, text)
    imported++
  }
  writeFileSync(VE, JSON.stringify(ve, null, 2) + '\n')
  console.log(`Imported ${imported} translations into ${VE}. Check them with: git diff ${VE}`)
} else {
  console.log('Usage: node scripts/i18n.mjs report | import <file.csv>')
}
