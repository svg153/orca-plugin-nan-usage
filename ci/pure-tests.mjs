#!/usr/bin/env node
// Run the host-independent (pure) test suites in CI without the Orca CLI.
//
// The full suite (`orca plugin test .`) needs Orca's mock host; the pure helpers
// (format / view / launch / model-intel) do not. This script copies the sources
// to .ci-tmp, maps `orca/testing` to a minimal shim, and runs each pure suite
// with tsx. Exit code 1 if any suite fails.
import { mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const SHIM = `// Minimal stand-in for \`orca/testing\` (CI pure suites only).
import assert from 'node:assert/strict'
export { assert }
let pass = 0
let fail = 0
const queue = []
export function test(name, fn) {
  queue.push(
    Promise.resolve()
      .then(fn)
      .then(() => { pass += 1 })
      .catch((e) => { fail += 1; console.error('FAIL ' + name, e) }),
  )
}
Promise.all(queue).then(() => {
  setImmediate(() => {
    console.log('# tests ' + (pass + fail))
    console.log('# pass ' + pass)
    console.log('# fail ' + fail)
    if (fail) process.exitCode = 1
  })
})
`

const TMP = '.ci-tmp'
rmSync(TMP, { recursive: true, force: true })
mkdirSync(TMP, { recursive: true })
writeFileSync(join(TMP, '_testing.ts'), SHIM)

// Copy non-test sources so relative imports resolve inside .ci-tmp.
for (const f of readdirSync('src').filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
  writeFileSync(join(TMP, f), readFileSync(join('src', f), 'utf8'))
}

const SUITES = ['view.test.ts', 'launch.test.ts', 'model-intel.test.ts', 'format.test.ts']
let failed = 0
for (const f of SUITES) {
  try {
    readFileSync(join('src', f), 'utf8')
  } catch {
    continue // suite not present
  }
  const src = readFileSync(join('src', f), 'utf8').replace(/from 'orca\/testing'/g, "from './_testing.ts'")
  writeFileSync(join(TMP, f), src)
  process.stdout.write(`\n== ${f}\n`)
  try {
    execFileSync('npx', ['tsx', join(TMP, f)], { stdio: 'inherit', shell: true })
  } catch (e) {
    failed += 1
    console.error(`suite ${f} failed: ${e instanceof Error ? e.message : String(e)}`)
  }
}

if (process.env.KEEP_CI_TMP !== '1') rmSync(TMP, { recursive: true, force: true })
process.exit(failed ? 1 : 0)