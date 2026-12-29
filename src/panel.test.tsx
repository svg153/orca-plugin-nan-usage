// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'
import type { NanUsageSnapshot } from './protocol'

const snapshot: NanUsageSnapshot = {
  ok: true,
  fetchedAt: new Date().toISOString(),
  credits: {
    periodStart: '2026-12-01',
    periodEnd: '2027-01-01',
    allowance: 14000,
    used: 5690,
    remaining: 8310,
    packCredits: 0,
    frozen: false,
  },
  totals: { totalTokens: 14480000000, apiRequests: 131845, credits: 5691, cachedTokens: 14000000000 },
  byModel: [
    { model: 'deepseek-v4-flash', totalTokens: 5690000000, apiRequests: 29120, credits: 3223 },
    { model: 'qwen4-35b-a3b', totalTokens: 7550000000, apiRequests: 86132, credits: 0 },
  ],
}

test('first run: warns with a Callout when there is no API key', async () => {
  const host = mockHost({
    requests: {
      'usage.get': () => ({ ok: false, missingKey: true, fetchedAt: new Date().toISOString() }),
      'key.status': () => ({ source: 'none' }),
    },
  })
  const view = await mount(panel, { host })
  await view.select({ type: 'Tabs' }, 'clave')
  assert.ok(view.find({ type: 'Callout' }), 'el Callout de primera ejecución aparece')
  assert.ok(
    JSON.stringify(view.tree()).includes('Falta la API key'),
    'el título del Callout guía al usuario',
  )
  assert.ok(view.find({ text: 'Guardar clave' }), 'el botón de guardar sigue disponible')
})

test('dias tab: per-day chips colored by model tone', async () => {
  const history = [
    {
      date: '2026-12-27',
      credits: 100,
      parts: [
        { model: 'deepseek-v4-flash', credits: 60 },
        { model: 'qwen4-35b-a3b', credits: 40 },
      ],
    },
    {
      date: '2026-12-28',
      credits: 50,
      parts: [
        { model: 'deepseek-v4-flash', credits: 50 },
      ],
    },
  ]
  const host = mockHost({
    requests: {
      'usage.get': () => ({ ...snapshot, history }),
      'key.status': () => ({ source: 'env' }),
    },
  })
  const view = await mount(panel, { host })
  await view.select({ type: 'Tabs' }, 'dias')
  const tree = JSON.stringify(view.tree())
  assert.ok(tree.includes('deepseek-v4-flash'), 'la leyenda nombra los modelos')
  assert.ok(tree.includes('"tone":"success"'), 'el primer modelo recibe el tono success')
  assert.ok(tree.includes('12-28'), 'los días se muestran abreviados MM-DD')
})

test('shows the credit percent and refreshes on demand', async () => {
  let used = 5690
  // Stands in for src/worker.ts: what each plugin.request answers.
  const host = mockHost({
    requests: {
      'usage.get': () => ({ ...snapshot, credits: { ...snapshot.credits!, used } }),
      'usage.refresh': () => ({
        ...snapshot,
        fetchedAt: new Date().toISOString(),
        credits: { ...snapshot.credits!, used: (used = 13300) },
      }),
    },
  })
  const view = await mount(panel, { host })
  assert.equal(view.find({ role: 'status' })?.text, '41%')

  await view.press({ text: 'Actualizar' })
  assert.equal(view.find({ role: 'status' })?.text, '95%')

  // The worker posts changes: another open panel hears them.
  await view.post('usage.changed', {
    snapshot: { ...snapshot, credits: { ...snapshot.credits!, used: 7000 } },
  })
  assert.equal(view.find({ role: 'status' })?.text, '50%')
})