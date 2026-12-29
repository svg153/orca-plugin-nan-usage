#!/usr/bin/env node
// i18n consistency check: every `data-i18n` key used in panel.html must exist in
// the DICT of src/i18n.ts with both English (source) and Spanish translations.
import { readFileSync } from 'node:fs'

const errors = []

const html = readFileSync('panel.html', 'utf8')
const used = new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))

const i18n = readFileSync('src/i18n.ts', 'utf8')
const ui = readFileSync('src/ui.ts', 'utf8')
const dict = new Map()
for (const m of i18n.matchAll(/'([a-z0-9.]+)':\s*\{\s*en:\s*'([^']*)',\s*es:\s*'([^']*)'\s*\}/g)) {
  dict.set(m[1], { en: m[2], es: m[3] })
}

for (const key of used) {
  const entry = dict.get(key)
  if (!entry) errors.push(`panel.html uses data-i18n="${key}" but it is missing from DICT`)
  else {
    if (!entry.en) errors.push(`i18n "${key}" missing English (source) value`)
    if (!entry.es) errors.push(`i18n "${key}" missing Spanish translation`)
  }
}

// Keys defined but never used in the HTML are fine (t() uses them dynamically),
// but warn about unused ones to keep the dict honest.
const unused = [...dict.keys()].filter((k) => !used.has(k) && !i18n.includes(`t('${k}')`) && !ui.includes(`t('${k}')`))
if (unused.length) console.log('note: DICT keys only reachable via t(): ' + unused.join(', '))

if (errors.length) {
  console.error('i18n check FAILED:')
  for (const e of errors) console.error(' - ' + e)
  process.exit(1)
}
console.log(`i18n ok: ${used.size} keys used, ${dict.size} defined`)