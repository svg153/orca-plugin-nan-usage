import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveKey, recommend, creditsSnapshot } from './server.mjs'
import { MODEL_INTEL, USE_CASES } from './intel.mjs'

test('resolveKey prefers NAN_API_KEY env', () => {
  assert.equal(resolveKey({ NAN_API_KEY: 'k1' }, '/nonexistent'), 'k1')
})

test('resolveKey falls back to providers.json shape', () => {
  // home without .copilot -> null
  assert.equal(resolveKey({}, '/nonexistent-home'), null)
})

test('creditsSnapshot errors without key', async () => {
  const r = await creditsSnapshot(null)
  assert.equal(r.ok, false)
  assert.match(r.error, /no API key/)
})

test('recommend returns top picks for a use case', () => {
  const picks = recommend('code', 3)
  assert.ok(picks.length > 0)
  assert.ok(picks[0].free === true, 'free models first')
  for (const p of picks) assert.ok(MODEL_INTEL.some((m) => m.id === p.id))
})

test('USE_CASES enum matches intel useCases', () => {
  for (const m of MODEL_INTEL) for (const u of m.useCases) assert.ok(USE_CASES.includes(u))
})
