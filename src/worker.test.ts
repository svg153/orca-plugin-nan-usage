/// <reference types="node" />
// Runs src/worker.ts's activate(orca) with the orca object Orca passes, over a mock host.
import type { JsonValue } from 'orca'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'
import { crossingAlerts, daySegments, legendOf, modelLimitAlerts, spark, statusText, statusTone, statusTooltip } from './format'
import type { NanUsageSnapshot } from './protocol'

const freshSnapshot: NanUsageSnapshot = {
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
    { model: 'deepseek-v4-flash', totalTokens: 5690000000, apiRequests: 29120, credits: 3223, promptTokens: 5100000000, completionTokens: 560000000, cachedTokens: 4900000000 },
    { model: 'qwen4-35b-a3b', totalTokens: 7550000000, apiRequests: 86132, credits: 0, promptTokens: 7000000000, completionTokens: 550000000, cachedTokens: 6800000000 },
  ],
}

test('status bar text, tone and tooltip', () => {
  assert.equal(statusText(freshSnapshot), 'NaN 5.7k/14.0k cr · 41%')
  assert.equal(statusTone(freshSnapshot), 'success')
  assert.equal(
    statusTone({ ...freshSnapshot, credits: { ...freshSnapshot.credits!, used: 10500 } }),
    'warning',
  )
  assert.equal(
    statusTone({ ...freshSnapshot, credits: { ...freshSnapshot.credits!, used: 13300 } }),
    'danger',
  )
  assert.equal(statusText({ ok: false, error: 'x', fetchedAt: '' }), 'NaN —')
  assert.ok(statusTooltip(freshSnapshot).includes('deepseek-v4-flash'))
  assert.ok(statusTooltip({ ok: false, error: 'HTTP 401', fetchedAt: '' }).includes('401'))
  assert.ok(statusText(freshSnapshot).length <= 64)
  assert.ok(statusTooltip(freshSnapshot).length <= 256)
})

test('month window starts on the first', () => {
  assert.deepEqual(main.monthWindow(new Date('2026-12-28T12:00:00Z')), {
    start: '2026-12-01',
    end: '2026-12-28',
  })
})

test('crossing alerts fire once per crossing and re-arm below the threshold', () => {
  const none = { warned: false, critical: false }
  // Sube a 41%: nada.
  assert.deepEqual(crossingAlerts(41, none, 70, 90), { next: none, fired: [] })
  // Cruza 70%: dispara warn una vez.
  const w = crossingAlerts(75, none, 70, 90)
  assert.deepEqual(w.fired, ['warn'])
  assert.deepEqual(w.next, { warned: true, critical: false })
  // Sigue en 75%: no repite.
  assert.deepEqual(crossingAlerts(75, w.next, 70, 90), { next: w.next, fired: [] })
  // Cruza 90%: dispara critical (warn ya estaba).
  const c = crossingAlerts(95, w.next, 70, 90)
  assert.deepEqual(c.fired, ['critical'])
  assert.deepEqual(c.next, { warned: true, critical: true })
  // Baja a 80%: rearma warn pero no critical.
  const back = crossingAlerts(80, c.next, 70, 90)
  assert.deepEqual(back.fired, [])
  assert.deepEqual(back.next, { warned: true, critical: false })
  // Baja de 70%: rearma todo.
  const reset = crossingAlerts(40, back.next, 70, 90)
  assert.deepEqual(reset.next, { warned: false, critical: false })
  // De golpe a 95% desde cero: dispara warn y critical.
  const jump = crossingAlerts(95, none, 70, 90)
  assert.deepEqual(jump.fired, ['critical'])
  // Sin créditos: no dispara ni cambia.
  assert.deepEqual(crossingAlerts(null, c.next, 70, 90), { next: c.next, fired: [] })
})

test('maps the /v1/usage response, grouping day rows by model', () => {
  const snap = main.mapUsageResponse(
    {
      credits: {
        period_start: '2026-12-01T00:00:00Z',
        period_end: '2027-01-01T00:00:00Z',
        allowance: 14000,
        used: 5690,
        remaining: 8310,
        pack_credits: 0,
        frozen: false,
      },
      totals: { total_tokens: 14480000000, api_requests: 131845, credits: 5691, cached_tokens: 14000000000 },
      data: [
        { model: 'deepseek-v4-flash', total_tokens: 3000000000, api_requests: 100, credits: 1500 },
        { model: 'deepseek-v4-flash', total_tokens: 2690000000, api_requests: 100, credits: 1723 },
        { model: 'qwen4-35b-a3b', total_tokens: 7550000000, api_requests: 86132, credits: 0 },
      ],
    },
    '2026-12-28T00:00:00.000Z',
  )
  assert.equal(snap.ok, true)
  assert.equal(snap.credits?.allowance, 14000)
  assert.equal(snap.credits?.periodStart, '2026-12-01')
  assert.equal(snap.byModel?.length, 2)
  assert.equal(snap.byModel?.[0].model, 'deepseek-v4-flash')
  assert.equal(snap.byModel?.[0].totalTokens, 5690000000)
  assert.equal(snap.byModel?.[0].credits, 3223)
  assert.equal(snap.byModel?.[1].model, 'qwen4-35b-a3b')
})

test('maps credits.model_limits into snapshot.modelLimits', () => {
  const snap = main.mapUsageResponse(
    {
      credits: {
        allowance: 100,
        used: 10,
        remaining: 90,
        model_limits: [
          { model: 'deepseek-v4-flash', used_credits: 30, limit_credits: null, limit_reached: false },
          { model: 'glm5.3', used_credits: 5, limit_credits: 4, limit_reached: true },
        ],
      },
      totals: {},
      data: [],
    },
    '2026-12-28T00:00:00.000Z',
  )
  assert.equal(snap.modelLimits?.length, 2)
  assert.deepEqual(snap.modelLimits?.[0], {
    model: 'deepseek-v4-flash',
    usedCredits: 30,
    limitCredits: null,
    limitReached: false,
  })
  assert.deepEqual(snap.modelLimits?.[1], {
    model: 'glm5.3',
    usedCredits: 5,
    limitCredits: 4,
    limitReached: true,
  })
  // Sin model_limits en la respuesta → undefined.
  const bare = main.mapUsageResponse({ credits: { allowance: 1, used: 0 }, totals: {}, data: [] }, 'x')
  assert.equal(bare.modelLimits, undefined)
})

test('mergeUsagePages concatenates rows and keeps last-page totals/credits', () => {
  const merged = main.mergeUsagePages([
    { data: [{ date: 'a' }], totals: { n: 1 }, credits: { used: 1 } },
    { data: [{ date: 'b' }, { date: 'c' }], totals: { n: 2 }, credits: { used: 2 } },
  ])
  assert.equal((merged.data as unknown[]).length, 3)
  assert.deepEqual(merged.totals, { n: 2 })
  assert.deepEqual(merged.credits, { used: 2 })
})

test('sanitizeBaseUrl checks the scheme only: https on any host, http on localhost', () => {
  assert.equal(main.sanitizeBaseUrl('https://api.nan.builders/v1/'), 'https://api.nan.builders/v1')
  assert.equal(main.sanitizeBaseUrl('https://proxy.example/v1/'), 'https://proxy.example/v1')
  assert.equal(main.sanitizeBaseUrl('http://localhost:8080/v1'), 'http://localhost:8080/v1')
  assert.equal(main.sanitizeBaseUrl('http://127.0.0.1:8080/v1'), 'http://127.0.0.1:8080/v1')
  assert.equal(main.sanitizeBaseUrl('http://evil.example/v1'), 'https://api.nan.builders/v1')
  assert.equal(main.sanitizeBaseUrl('file:///etc/passwd'), 'https://api.nan.builders/v1')
  assert.equal(main.sanitizeBaseUrl('not a url'), 'https://api.nan.builders/v1')
  assert.equal(main.sanitizeBaseUrl(undefined), 'https://api.nan.builders/v1')
})

test('concurrent refreshes share a single network call', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.NAN_API_KEY
  process.env.NAN_API_KEY = 'test-key'
  let calls = 0
  globalThis.fetch = (async () => {
    calls += 1
    return new Response(JSON.stringify({ credits: { allowance: 1, used: 0 }, totals: {}, data: [] }), {
      status: 200,
    })
  }) as typeof fetch
  try {
    const host = mockHost({ storage: {} })
    const worker = await mountWorker(main, { host })
    const [a, b] = await Promise.all([
      worker.request('usage.refresh'),
      worker.request('usage.refresh'),
    ])
    assert.equal(calls, 1)
    assert.equal(a.ok, true)
    assert.equal(b.ok, true)
    await worker.deactivate()
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.NAN_API_KEY
    else process.env.NAN_API_KEY = originalKey
  }
})

test('legendOf/daySegments/spark map models to the five Orca tones', () => {
  const history = [
    {
      date: '2026-12-01',
      credits: 10,
      parts: [
        { model: 'a', credits: 6 },
        { model: 'b', credits: 3 },
        { model: 'c', credits: 1 },
      ],
    },
    { date: '2026-12-02', credits: 5, parts: [{ model: 'a', credits: 5 }] },
  ]
  const legend = legendOf(history)
  assert.equal(legend.length, 3)
  assert.equal(legend[0].model, 'a')
  assert.equal(legend[0].tone, 'success')
  assert.equal(legend[1].tone, 'warning')
  const segs = daySegments(
    [
      { model: 'a', credits: 6 },
      { model: 'z', credits: 4 },
    ],
    legend,
  )
  assert.deepEqual(segs, [
    { model: 'a', credits: 6, tone: 'success' },
    { model: 'otros', credits: 4, tone: 'neutral' },
  ])
  assert.equal(spark([0, 0, 10]), '  █')
  assert.equal(spark([5, 5]), '██')
})

test('modelLimitAlerts fires only newly-reached models and re-arms when cleared', () => {
  const a = modelLimitAlerts(['x'], [])
  assert.deepEqual(a.fired, ['x'])
  assert.deepEqual(a.next, ['x'])
  const b = modelLimitAlerts(['x', 'y'], ['x'])
  assert.deepEqual(b.fired, ['y'])
  const c = modelLimitAlerts([], ['x', 'y'])
  assert.deepEqual(c.fired, [])
  assert.deepEqual(c.next, [])
  const d = modelLimitAlerts(['x'], [])
  assert.deepEqual(d.fired, ['x']) // re-armado tras haberse limpiado
})

test('maps daily rows into snapshot.history (ascending, last 14)', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    model: 'm',
    total_tokens: 1,
    api_requests: 1,
    credits: i + 1,
  }))
  const snap = main.mapUsageResponse({ credits: { allowance: 1, used: 1 }, totals: {}, data: rows }, 'x')
  assert.equal(snap.history?.length, 14)
  assert.equal(snap.history?.[0].date, '2026-12-07')
  assert.equal(snap.history?.[13].credits, 20)
  // desglose por modelo dentro de cada día
  assert.deepEqual(snap.history?.[13].parts, [{ model: 'm', credits: 20 }])
  const mixed = main.mapUsageResponse(
    {
      credits: { allowance: 1, used: 1 },
      totals: {},
      data: [
        { date: '2026-12-01', model: 'a', credits: 3 },
        { date: '2026-12-01', model: 'b', credits: 7 },
      ],
    },
    'x',
  )
  assert.deepEqual(mixed.history?.[0].parts, [
    { model: 'b', credits: 7 },
    { model: 'a', credits: 3 },
  ])
})

test('status bar guides the user when the key is missing (v0.3.1)', () => {
  const s = { ok: false, missingKey: true, fetchedAt: 'x' } as NanUsageSnapshot
  assert.equal(statusText(s), 'NaN: falta API key')
  assert.equal(statusTone(s), 'warning')
  assert.match(statusTooltip(s), /panel NaN Usage/)
  // Un snapshot ok normal no se ve afectado.
  const ok = { ...freshSnapshot } as NanUsageSnapshot
  assert.notEqual(statusText(ok), 'NaN: falta API key')
})
test('key.set stores the key in secrets and key.status reports the source', async () => {
  const originalKey = process.env.NAN_API_KEY
  delete process.env.NAN_API_KEY
  try {
    const host = mockHost({ secrets: {} })
    const worker = await mountWorker(main, { host })
    const before = await worker.request('key.status')
    assert.notEqual(before.source, 'secret')
    const saved = await worker.request('key.set', { value: 'nan-test' })
    assert.equal(saved.ok, true)
    assert.equal(saved.source, 'secret')
    assert.deepEqual(await worker.request('key.status'), { source: 'secret' })
    const empty = await worker.request('key.set', { value: '   ' })
    assert.equal(empty.ok, false)
    await worker.deactivate()
  } finally {
    if (originalKey !== undefined) process.env.NAN_API_KEY = originalKey
  }
})

test('usage.get answers from a fresh cache without any network', async () => {
  const host = mockHost({ storage: { 'usage.cache': freshSnapshot } })
  const worker = await mountWorker(main, { host })
  assert.deepEqual(await worker.request('usage.get'), freshSnapshot)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('usage.refresh fetches, caches and tells open panels', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.NAN_API_KEY
  process.env.NAN_API_KEY = 'test-key'
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        credits: { period_start: '2026-12-01', period_end: '2027-01-01', allowance: 100, used: 95, remaining: 5 },
        totals: { total_tokens: 10, api_requests: 1, credits: 1 },
        data: [],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )) as typeof fetch
  try {
    const host = mockHost({ storage: {} })
    const worker = await mountWorker(main, { host })
    const s = await worker.request('usage.refresh')
    assert.equal(s.ok, true)
    assert.equal(s.credits?.used, 95)
    assert.equal(statusTone(s), 'danger')
    // El snapshot quedó en storage: usage.get lo devuelve sin red.
    const again = await worker.request('usage.get')
    assert.equal(again.credits?.used, 95)
    assert.ok(worker.posts.some((p) => p.event === 'usage.changed'))
    assert.deepEqual(worker.refusals, [])
    await worker.deactivate()
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.NAN_API_KEY
    else process.env.NAN_API_KEY = originalKey
  }
})

/** Mounts the worker, requests `models.intel` and returns the `/models` URLs it fetched. */
async function modelsRequests(baseUrl: string, storage: Record<string, JsonValue> = {}) {
  const originalFetch = globalThis.fetch
  const urls: string[] = []
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url.endsWith('/models')) urls.push(url)
    return new Response(JSON.stringify({ data: [] }), { status: 200 })
  }) as typeof fetch
  try {
    const host = mockHost({
      settings: { baseUrl },
      secrets: { apiKey: 'dummy' },
      storage: { 'usage.cache': freshSnapshot, ...storage },
    })
    const worker = await mountWorker(main, { host })
    await worker.request('models.intel')
    const cache = host.data().storage['models.cache'] as JsonValue
    await worker.deactivate()
    return { urls, cache }
  } finally {
    globalThis.fetch = originalFetch
  }
}

test('/models is requested from the configured baseUrl, not the default host', async () => {
  const { urls } = await modelsRequests('https://proxy.example/v1/')
  assert.deepEqual(urls, ['https://proxy.example/v1/models'])
})

test('models.cache is reused only for the baseUrl it came from', async () => {
  const { cache } = await modelsRequests('https://a.example/v1')
  const same = await modelsRequests('https://a.example/v1', { 'models.cache': cache })
  assert.deepEqual(same.urls, [])
  const changed = await modelsRequests('https://b.example/v1', { 'models.cache': cache })
  assert.deepEqual(changed.urls, ['https://b.example/v1/models'])
  // Entries written before the cache recorded its endpoint are not reused.
  const oldFormat = { at: new Date().toISOString(), map: {} }
  const legacy = await modelsRequests('https://a.example/v1', { 'models.cache': oldFormat })
  assert.deepEqual(legacy.urls, ['https://a.example/v1/models'])
})
