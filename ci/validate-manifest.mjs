#!/usr/bin/env node
// Manifest + media policy check (runs in CI without the Orca CLI).
// Mirrors the rules Orca's directory applies: required fields, panel contract,
// icon/screenshot dimensions, size limits, and the unofficial-branding policy.
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const errors = []
const ok = []

const manifest = JSON.parse(readFileSync('orca-plugin.json', 'utf8'))

// Required fields
for (const field of ['id', 'name', 'version', 'description', 'engines']) {
  if (!manifest[field]) errors.push(`manifest: missing "${field}"`)
}
if (!/^\d+\.\d+\.\d+$/.test(manifest.version ?? '')) errors.push(`manifest: version not semver (${manifest.version})`)
if (!manifest.engines?.orca) errors.push('manifest: missing engines.orca')

// Unofficial-branding policy: must not impersonate NaN Builders
if (!/unofficial/i.test(manifest.description ?? '')) {
  errors.push('manifest: description must state it is an unofficial community plugin')
}

// Panels contract
const panel = manifest.contributes?.panels?.[0]
if (!panel) errors.push('manifest: missing contributes.panels[0]')
else {
  if (panel.ui !== 'html') errors.push('manifest: panel.ui must be "html"')
  if (!panel.id) errors.push('manifest: panel missing id')
}

// PNG dimension reader (IHDR)
function pngSize(path) {
  const buf = readFileSync(path)
  if (buf.readUInt32BE(0) !== 0x89504e47) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length }
}

const icon = pngSize('media/icon.png')
if (!icon) errors.push('media/icon.png: not a readable PNG')
else {
  if (icon.width < 128 || icon.height < 128) errors.push(`media/icon.png: must be >=128x128 (got ${icon.width}x${icon.height})`)
  if (icon.bytes > 256 * 1024) errors.push(`media/icon.png: must be <=256KB (got ${icon.bytes})`)
  else ok.push(`icon ${icon.width}x${icon.height}`)
}

const cover = pngSize('media/cover.png')
if (!cover) errors.push('media/cover.png: not a readable PNG')

for (const s of manifest.screenshots ?? []) {
  const p = join(s.path ?? '')
  if (!existsSync(p)) {
    errors.push(`screenshots: missing ${p}`)
    continue
  }
  const size = pngSize(p)
  if (!size) {
    errors.push(`screenshots: ${p} not a readable PNG`)
    continue
  }
  if (size.width < 1280 || size.height < 800) {
    errors.push(`screenshots: ${p} must be >=1280x800 (got ${size.width}x${size.height})`)
  } else ok.push(`${p} ${size.width}x${size.height}`)
}

if (errors.length) {
  console.error('manifest validation FAILED:')
  for (const e of errors) console.error(' - ' + e)
  process.exit(1)
}
console.log('manifest validation ok:', ok.join(', '))