// NaN Usage plugin worker: queries NaN Builders `GET /v1/usage`, keeps the
// snapshot in storage and keeps the status bar item (`nan-credits`) fresh.
// Orca transpiles this file on load: no build step. A save restarts the
// worker and loses its in-memory state, hence the snapshot lives in orca.storage.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import type { JsonValue, OrcaWorkerApi } from 'orca/worker'
import {
  crossingAlerts,
  fmtNum,
  modelLimitAlerts,
  statusText,
  statusTone,
  statusTooltip,
  type AlertState,
} from './format'
import type { NanUsageSnapshot, IntelRow, WindowsPayload } from './protocol'
import {
  MODEL_INTEL,
  effectiveCrPer1M,
  publishedBlendCr,
  type ModelIntel,
} from './model-intel'
import { applyArm, isLaunchAgent, isValidModelId, type LaunchArm } from './launch'

const CACHE_KEY = 'usage.cache'
const ALERT_KEY = 'alert.state'
const MODEL_ALERT_KEY = 'alert.modelLimits'
/** In-memory launch arm (the hook is synchronous; it cannot await storage). */
let pendingArm: LaunchArm | null = null
const STATUS_ITEM_ID = 'nan-credits'

/** Valores por defecto de las settings declaradas en el manifiesto. */
export type NanUsageSettings = {
  refreshMs: number
  warnPercent: number
  criticalPercent: number
  baseUrl: string
}

export const DEFAULT_SETTINGS: NanUsageSettings = {
  refreshMs: 5 * 60_000,
  warnPercent: 70,
  criticalPercent: 90,
  baseUrl: 'https://api.nan.builders/v1',
}

/** Lee las settings del plugin (las declaradas leen su default hasta que se cambian). */
export async function readSettings(orca: OrcaWorkerApi): Promise<NanUsageSettings> {
  const [refresh, warn, critical, base] = await Promise.all([
    orca.settings.get('refreshMinutes'),
    orca.settings.get('warnPercent'),
    orca.settings.get('criticalPercent'),
    orca.settings.get('baseUrl'),
  ])
  const num = (v: JsonValue | undefined, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : d
  const str = (v: JsonValue | undefined, d: string) =>
    typeof v === 'string' && v.trim() !== '' ? v.trim() : d
  const minutes = Math.min(60, Math.max(1, num(refresh, 5)))
  return {
    refreshMs: minutes * 60_000,
    warnPercent: Math.min(100, Math.max(1, num(warn, 70))),
    criticalPercent: Math.min(100, Math.max(1, num(critical, 90))),
    baseUrl: str(base, DEFAULT_SETTINGS.baseUrl),
  }
}

/** Origen de la API key, en orden de preferencia. */
export type KeySource = 'secret' | 'env' | 'providers.json' | 'none'

/** La clave, en orden: secret store del plugin → variable de entorno →
 *  `~/.copilot/providers.json` (BYOK de Copilot CLI; `providers` es un array, no un map). */
export async function resolveKey(orca: OrcaWorkerApi): Promise<{ key: string | null; source: KeySource }> {
  try {
    const fromSecrets = await orca.secrets.get('apiKey')
    if (fromSecrets) return { key: fromSecrets, source: 'secret' }
  } catch {
    // Keyring unavailable (e.g. Linux without a key store): fall through to next source.
  }
  const fromEnv = process.env.NAN_API_KEY
  if (fromEnv) return { key: fromEnv, source: 'env' }
  try {
    const raw = await readFile(path.join(homedir(), '.copilot', 'providers.json'), 'utf8')
    const parsed = JSON.parse(raw) as {
      providers?: Array<{ name?: string; apiKey?: string }> | Record<string, { apiKey?: string }>
    }
    const providers = parsed.providers
    const k = Array.isArray(providers)
      ? (providers.find((p) => p?.name === 'nan')?.apiKey ?? null)
      : (providers?.nan?.apiKey ?? null)
    if (k) return { key: k, source: 'providers.json' }
  } catch {
    // No readable providers.json: continue without a key.
  }
  return { key: null, source: 'none' }
}

/** Credit-period window: day 1 of current month → today (UTC). */
export function monthWindow(now: Date = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  return { start: fmt(start), end: fmt(now) }
}

/** Raw `GET /v1/usage` response → typed snapshot (groups day×model rows). */
export function mapUsageResponse(data: Record<string, unknown>, fetchedAt: string): NanUsageSnapshot {
  const rawCredits = (data.credits ?? {}) as Record<string, unknown>
  const rawTotals = (data.totals ?? {}) as Record<string, unknown>
  const rows = Array.isArray(data.data) ? (data.data as Record<string, unknown>[]) : []

  const byModelMap = new Map<
    string,
    { totalTokens: number; apiRequests: number; credits: number; promptTokens: number; completionTokens: number; cachedTokens: number }
  >()
  for (const row of rows) {
    const model = typeof row.model === 'string' ? row.model : 'unknown'
    const acc =
      byModelMap.get(model) ??
      { totalTokens: 0, apiRequests: 0, credits: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0 }
    acc.totalTokens += Number(row.total_tokens ?? 0)
    acc.apiRequests += Number(row.api_requests ?? 0)
    acc.credits += Number(row.credits ?? 0)
    acc.promptTokens += Number(row.prompt_tokens ?? 0)
    acc.completionTokens += Number(row.completion_tokens ?? 0)
    acc.cachedTokens += Number(row.cached_tokens ?? 0)
    byModelMap.set(model, acc)
  }

  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const rawLimits = Array.isArray(rawCredits.model_limits)
    ? (rawCredits.model_limits as Record<string, unknown>[])
    : []
  const byDateMap = new Map<string, Map<string, number>>()
  for (const row of rows) {
    const date = typeof row.date === 'string' ? row.date.slice(0, 10) : ''
    if (!date) continue
    const model = typeof row.model === 'string' ? row.model : 'unknown'
    let perModel = byDateMap.get(date)
    if (!perModel) {
      perModel = new Map()
      byDateMap.set(date, perModel)
    }
    perModel.set(model, (perModel.get(model) ?? 0) + num(row.credits))
  }
  const snapshot: NanUsageSnapshot = {
    ok: true,
    fetchedAt,
    totals: {
      totalTokens: num(rawTotals.total_tokens),
      apiRequests: num(rawTotals.api_requests),
      credits: num(rawTotals.credits),
      cachedTokens: num(rawTotals.cached_tokens),
    },
    byModel: [...byModelMap.entries()]
      .map(([model, v]) => ({ model, ...v }))
      .sort((a, b) => b.credits - a.credits || b.totalTokens - a.totalTokens),
  }
  const rawAll = (data.all_time ?? {}) as Record<string, unknown>
  if (num(rawAll.total_tokens) > 0) snapshot.allTimeTokens = num(rawAll.total_tokens)
  // Absent keys are omitted rather than left `undefined`: the host rejects
  // storage/post payloads with non-JsonValue values.
  if (rawCredits.allowance !== undefined || rawCredits.used !== undefined) {
    snapshot.credits = {
      periodStart: String(rawCredits.period_start ?? '').slice(0, 10),
      periodEnd: String(rawCredits.period_end ?? '').slice(0, 10),
      allowance: num(rawCredits.allowance),
      used: num(rawCredits.used),
      remaining: num(rawCredits.remaining),
      packCredits: num(rawCredits.pack_credits),
      frozen: Boolean(rawCredits.frozen),
    }
  }
  if (rawLimits.length > 0) {
    snapshot.modelLimits = rawLimits.map((l) => ({
      model: typeof l.model === 'string' ? l.model : 'unknown',
      usedCredits: num(l.used_credits),
      limitCredits: typeof l.limit_credits === 'number' ? l.limit_credits : null,
      limitReached: Boolean(l.limit_reached),
    }))
  }
  const history = [...byDateMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, perModel]) => ({
      date,
      credits: [...perModel.values()].reduce((a, b) => a + b, 0),
      parts: [...perModel.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([model, credits]) => ({ model, credits })),
    }))
  if (history.length > 0) snapshot.history = history
  return snapshot
}

function isSnapshot(value: unknown): value is NanUsageSnapshot {
  return typeof value === 'object' && value !== null && 'ok' in value && 'fetchedAt' in value
}

/** Checks the scheme of `settings.baseUrl` (https, or http on localhost for dev) and falls back to
 *  the default. The host is not restricted: the Bearer key is sent to whichever one is configured. */
export function sanitizeBaseUrl(raw: string | undefined): string {
  const fallback = 'https://api.nan.builders/v1'
  if (!raw) return fallback
  try {
    const u = new URL(raw)
    if (u.protocol === 'https:') return raw.replace(/\/+$/, '')
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
      return raw.replace(/\/+$/, '')
    }
  } catch {
    // Malformed value: fall back to default.
  }
  return fallback
}

/** Merge `/v1/usage` pages: rows are concatenated; `totals`/`credits` come from the
 *  last page (the API repeats them identically on every page). */
export function mergeUsagePages(pages: Record<string, unknown>[]): Record<string, unknown> {
  const rows: unknown[] = []
  for (const p of pages) {
    if (Array.isArray(p.data)) rows.push(...p.data)
  }
  const last = pages[pages.length - 1] ?? {}
  return { ...last, data: rows }
}

const MAX_USAGE_PAGES = 20

/** Descarga la ventana completa siguiendo `next_cursor` (la API pagina a 100 filas). */
async function fetchUsageWindow(
  baseUrl: string,
  start: string,
  end: string,
  key: string,
): Promise<Record<string, unknown>> {
  const pages: Record<string, unknown>[] = []
  let cursor: string | null = null
  for (let page = 0; page < MAX_USAGE_PAGES; page++) {
    const url = new URL(`${baseUrl}/usage`)
    url.searchParams.set('start_date', start)
    url.searchParams.set('end_date', end)
    if (cursor) url.searchParams.set('cursor', cursor)
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`)
    const data = (await res.json()) as Record<string, unknown>
    pages.push(data)
    const more = data.has_more === true && typeof data.next_cursor === 'string'
    cursor = more ? (data.next_cursor as string) : null
    if (!cursor) break
  }
  return mergeUsagePages(pages)
}

async function fetchSnapshot(orca: OrcaWorkerApi, baseUrl: string): Promise<NanUsageSnapshot> {
  const fetchedAt = new Date().toISOString()
  const { key } = await resolveKey(orca)
  if (!key) {
    return {
      ok: false,
      missingKey: true,
      error: 'NAN_API_KEY no encontrada (secret store del plugin, variable de entorno o ~/.copilot/providers.json)',
      fetchedAt,
    }
  }
  const { start, end } = monthWindow()
  try {
    const data = await fetchUsageWindow(sanitizeBaseUrl(baseUrl), start, end, key)
    return mapUsageResponse(data, fetchedAt)
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), fetchedAt }
  }
}

async function cachedSnapshot(orca: OrcaWorkerApi, refreshMs: number): Promise<NanUsageSnapshot | null> {
  const cached = await orca.storage.get(CACHE_KEY)
  // Los snapshots de error nunca cuentan como frescos: si se cachean, un fallo transitorio
  // congela la barra durante todo el TTL.
  if (!isSnapshot(cached) || !cached.ok) return null
  const age = Date.now() - new Date(cached.fetchedAt).getTime()
  if (!Number.isFinite(age) || age < 0 || age >= refreshMs) return null
  return cached
}

function isAlertState(value: unknown): value is AlertState {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as AlertState).warned === 'boolean' &&
    typeof (value as AlertState).critical === 'boolean'
  )
}

/** Fire native notifications when crossing credit thresholds (re-arms when dropping). */
async function checkAlerts(
  orca: OrcaWorkerApi,
  snapshot: NanUsageSnapshot,
  settings: NanUsageSettings,
): Promise<void> {
  if (!snapshot.ok) return

  // Per-model limit alerts (credits.model_limits[].limit_reached),
  // independent of whether the snapshot carries credits.
  const reachedNow = (snapshot.modelLimits ?? []).filter((l) => l.limitReached).map((l) => l.model)
  const rawModels = await orca.storage.get(MODEL_ALERT_KEY)
  const prevModels = Array.isArray(rawModels) ? (rawModels as string[]) : []
  const { next: nextModels, fired: firedModels } = modelLimitAlerts(reachedNow, prevModels)
  await orca.storage.set(MODEL_ALERT_KEY, nextModels)
  for (const model of firedModels) {
    orca.log(`alerta límite de modelo alcanzado: ${model}`)
    try {
      await orca.host.call('notifications.show', {
        title: `NaN Builders: límite alcanzado en ${model}`,
        body: 'El modelo reporta limit_reached en /v1/usage; revisa el panel NaN Usage → Modelos.',
      })
    } catch (err) {
      orca.log(`notifications.show falló: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  if (!snapshot.credits || snapshot.credits.allowance <= 0) return
  const pct = Math.round((snapshot.credits.used / snapshot.credits.allowance) * 100)
  const raw = await orca.storage.get(ALERT_KEY)
  const prev: AlertState = isAlertState(raw) ? raw : { warned: false, critical: false }
  const { next, fired } = crossingAlerts(pct, prev, settings.warnPercent, settings.criticalPercent)
  await orca.storage.set(ALERT_KEY, next)
  for (const f of fired) {
    const title =
      f === 'critical'
        ? `NaN Builders: ${pct}% de créditos usados`
        : `NaN Builders: aviso de créditos (${pct}%)`
    const body = `Quedan ${fmtNum(snapshot.credits.remaining)} de ${fmtNum(snapshot.credits.allowance)} créditos (periodo ${snapshot.credits.periodStart} → ${snapshot.credits.periodEnd}).`
    orca.log(`alerta ${f} (${pct}%)`)
    try {
      await orca.host.call('notifications.show', { title, body })
    } catch (err) {
      orca.log(`notifications.show falló: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

/** Normalised capabilities per model (what the rows consume). */
type ModelCaps = { contextWindow: number | null; vision: boolean; reasoning: boolean; tools: boolean }

/** Capabilities from `/models` on the configured endpoint, cached 24 h for that endpoint only. */
async function fetchCapabilities(orca: OrcaWorkerApi, baseUrl: string): Promise<Map<string, ModelCaps>> {
  const base = sanitizeBaseUrl(baseUrl)
  const raw = await orca.storage.get('models.cache')
  if (raw && typeof raw === 'object' && 'at' in (raw as object) && 'map' in (raw as object)) {
    const c = raw as { at: string; baseUrl?: string; map: Record<string, ModelCaps> }
    if (c.baseUrl === base && Date.now() - Date.parse(c.at) < 86_400_000) return new Map(Object.entries(c.map))
  }
  const { key } = await resolveKey(orca)
  const map = new Map<string, ModelCaps>()
  if (!key) return map
  try {
    const res = await fetch(`${base}/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    })
    if (res.ok) {
      const d = (await res.json()) as {
        data?: {
          id?: string
          context_window?: unknown
          supports_vision?: unknown
          supports_reasoning?: unknown
          supports_function_calling?: unknown
        }[]
      }
      for (const m of d.data ?? []) {
        if (typeof m.id === 'string') {
          map.set(m.id, {
            contextWindow: typeof m.context_window === 'number' ? m.context_window : null,
            vision: Boolean(m.supports_vision),
            reasoning: Boolean(m.supports_reasoning),
            tools: Boolean(m.supports_function_calling),
          })
        }
      }
      await orca.storage.set('models.cache', { at: new Date().toISOString(), baseUrl: base, map: Object.fromEntries(map) })
    }
  } catch (err) {
    orca.log(`fetch /v1/models falló: ${err instanceof Error ? err.message : String(err)}`)
  }
  return map
}

/** Inteligencia de modelos: tabla curada + capacidades + usage real; recoge modelos nuevos. */
async function buildIntel(orca: OrcaWorkerApi): Promise<IntelRow[]> {
  const settings = await readSettings(orca)
  const snap = (await cachedSnapshot(orca, settings.refreshMs)) ?? (await refresh(orca))
  const caps = await fetchCapabilities(orca, settings.baseUrl)
  const usage = new Map((snap.byModel ?? []).map((m) => [m.model, m]))
  const rows: IntelRow[] = []
  const push = (intel: ModelIntel, usedCredits: number, totalTokens: number) => {
    const c = caps.get(intel.id)
    rows.push({
      id: intel.id,
      name: intel.name,
      useCases: intel.useCases,
      tier: intel.tier,
      inputCr: intel.inputCr,
      cachedCr: intel.cachedCr,
      outputCr: intel.outputCr,
      zdr: intel.zdr,
      ext: intel.ext,
      free: intel.free,
      blurb: intel.blurb,
      effectiveCr: effectiveCrPer1M(usedCredits, totalTokens),
      blendCr: publishedBlendCr(intel),
      usedCredits,
      totalTokens,
      contextWindow: c?.contextWindow ?? null,
      vision: Boolean(c?.vision),
      reasoning: Boolean(c?.reasoning),
      tools: Boolean(c?.tools),
    })
  }
  for (const intel of MODEL_INTEL) {
    const u = usage.get(intel.id)
    push(intel, u?.credits ?? 0, u?.totalTokens ?? 0)
  }
  // Models present in usage but not yet catalogued: provisional row.
  for (const [id, u] of usage) {
    if (MODEL_INTEL.some((m) => m.id === id)) continue
    push(
      {
        id,
        name: id,
        useCases: ['everyday'],
        tier: 3,
        inputCr: null,
        cachedCr: null,
        outputCr: null,
        zdr: false,
        ext: false,
        free: u.credits === 0,
        blurb: 'New uncatalogued model: add to src/model-intel.ts for use cases & rates.',
      },
      u.credits,
      u.totalTokens,
    )
  }
  return rows
}

/** 24h/30d windows + 30d day×model series (KPIs and multi-line), cached. */
async function fetchWindows(orca: OrcaWorkerApi): Promise<WindowsPayload> {
  const settings = await readSettings(orca)
  const raw = await orca.storage.get('windows.cache')
  if (raw && typeof raw === 'object' && 'at' in (raw as object)) {
    const c = raw as { at: string; payload: WindowsPayload }
    if (Date.now() - Date.parse(c.at) < settings.refreshMs) return c.payload
  }
  const { key } = await resolveKey(orca)
  if (!key) return { ok: false, error: 'sin API key' }
  const base = sanitizeBaseUrl(settings.baseUrl)
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  const now = new Date()
  const end = fmt(now)
  try {
    const [h24raw, d30raw] = await Promise.all([
      fetchUsageWindow(base, fmt(new Date(now.getTime() - 86_400_000)), end, key),
      fetchUsageWindow(base, fmt(new Date(now.getTime() - 30 * 86_400_000)), end, key),
    ])
    const tot = (d: Record<string, unknown>) => {
      const t = (d.totals ?? {}) as Record<string, unknown>
      const n = (v: unknown) => (typeof v === 'number' ? v : 0)
      return { totalTokens: n(t.total_tokens), credits: n(t.credits), apiRequests: n(t.api_requests), cachedTokens: n(t.cached_tokens), promptTokens: n(t.prompt_tokens), completionTokens: n(t.completion_tokens) }
    }
    const byDate = new Map<string, Map<string, number>>()
    for (const row of (d30raw.data as Record<string, unknown>[]) ?? []) {
      const date = typeof row.date === 'string' ? row.date.slice(0, 10) : ''
      if (!date) continue
      const model = typeof row.model === 'string' ? row.model : 'unknown'
      let pm = byDate.get(date)
      if (!pm) { pm = new Map(); byDate.set(date, pm) }
      pm.set(model, (pm.get(model) ?? 0) + Number(row.total_tokens ?? 0))
    }
    const series = [...byDate.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, pm]) => ({ date, parts: [...pm.entries()].map(([model, tokens]) => ({ model, tokens })) }))
    const payload: WindowsPayload = { ok: true, h24: tot(h24raw), d30: tot(d30raw), series }
    await orca.storage.set('windows.cache', { at: new Date().toISOString(), payload })
    return payload
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Comparativa: mes anterior completo + ventana [-60d,-30d] para deltas de las KPIs. */
async function fetchCompare(orca: OrcaWorkerApi): Promise<{ ok: boolean; prevMonthTokens?: number; prevMonthCredits?: number; prev30dTokens?: number }> {
  const settings = await readSettings(orca)
  const raw = await orca.storage.get('compare.cache')
  if (raw && typeof raw === 'object' && 'at' in (raw as object)) {
    const c = raw as { at: string; payload: { ok: boolean; prevMonthTokens?: number; prevMonthCredits?: number; prev30dTokens?: number } }
    if (Date.now() - Date.parse(c.at) < settings.refreshMs) return c.payload
  }
  const { key } = await resolveKey(orca)
  if (!key) return { ok: false }
  const base = sanitizeBaseUrl(settings.baseUrl)
  const now = new Date()
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const prevEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0))
  try {
    const [pm, p30] = await Promise.all([
      fetchUsageWindow(base, fmt(prevStart), fmt(prevEnd), key),
      fetchUsageWindow(base, fmt(new Date(now.getTime() - 60 * 86_400_000)), fmt(new Date(now.getTime() - 30 * 86_400_000)), key),
    ])
    const t = (d: Record<string, unknown>) => (d.totals ?? {}) as Record<string, unknown>
    const n = (v: unknown) => (typeof v === 'number' ? v : 0)
    const payload = {
      ok: true,
      prevMonthTokens: n(t(pm).total_tokens),
      prevMonthCredits: n(t(pm).credits),
      prev30dTokens: n(t(p30).total_tokens),
    }
    await orca.storage.set('compare.cache', { at: new Date().toISOString(), payload })
    return payload
  } catch {
    return { ok: false }
  }
}

async function publish(orca: OrcaWorkerApi, snapshot: NanUsageSnapshot): Promise<void> {
  await orca.storage.set(CACHE_KEY, snapshot)
  try {
    await orca.host.call('statusBar.update', {
      id: STATUS_ITEM_ID,
      text: statusText(snapshot),
      tone: statusTone(snapshot),
      tooltip: statusTooltip(snapshot),
      visible: true,
    })
  } catch (err) {
    // The test mock host and older versions may not expose statusBar.update.
    orca.log(`statusBar.update omitido: ${err instanceof Error ? err.message : String(err)}`)
  }
  orca.panels.post('usage.changed', { snapshot })
}

/** Per-worker dedupe (WeakMap, not global): a timer and a simultaneous manual refresh of the same
 *  worker comparten la llamada de red; workers distintos (tests, varios mounts) no se pisan. */
const inflightByWorker = new WeakMap<object, Promise<NanUsageSnapshot>>()

async function refresh(
  orca: OrcaWorkerApi,
  opts: { force?: boolean } = {},
): Promise<NanUsageSnapshot> {
  const prev = inflightByWorker.get(orca)
  if (prev) return prev
  const p = doRefresh(orca, opts).finally(() => {
    inflightByWorker.delete(orca)
  })
  inflightByWorker.set(orca, p)
  return p
}

async function doRefresh(
  orca: OrcaWorkerApi,
  opts: { force?: boolean } = {},
): Promise<NanUsageSnapshot> {
  const settings = await readSettings(orca)
  if (!opts.force) {
    const cached = await cachedSnapshot(orca, settings.refreshMs)
    if (cached) return cached
  }
  const snapshot = await fetchSnapshot(orca, settings.baseUrl)
  orca.log(
    `refresh: ok=${snapshot.ok}${snapshot.credits ? ` credits=${snapshot.credits.used}/${snapshot.credits.allowance}` : ''}${snapshot.error ? ` error=${snapshot.error}` : ''}`,
  )
  await publish(orca, snapshot)
  await checkAlerts(orca, snapshot, settings)
  return snapshot
}

let timer: ReturnType<typeof setInterval> | undefined

/** Re-arra el intervalo con las settings vigentes (`refreshMinutes`). */
async function armInterval(orca: OrcaWorkerApi): Promise<void> {
  const settings = await readSettings(orca)
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    void refresh(orca).catch((err) => orca.log(`refresh periódico falló: ${String(err)}`))
  }, settings.refreshMs)
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.log('worker nan-usage activado')
  orca.commands.register('nan-usage.refresh', async () => {
    const s = await refresh(orca, { force: true })
    return s.ok ? statusText(s) : `NaN Builders: ${s.error ?? 'error'}`
  })

  orca.panels.handle('usage.get', async () => {
    const settings = await readSettings(orca)
    const cached = await cachedSnapshot(orca, settings.refreshMs)
    if (cached) return cached
    const existing = await orca.storage.get(CACHE_KEY)
    if (isSnapshot(existing)) return existing
    return refresh(orca)
  })

  orca.panels.handle('usage.refresh', async () => refresh(orca, { force: true }))

  orca.panels.handle('key.set', async ({ value }) => {
    const trimmed = typeof value === 'string' ? value.trim() : ''
    if (trimmed === '') return { ok: false, source: (await resolveKey(orca)).source }
    try {
      await orca.secrets.set('apiKey', trimmed)
    } catch (err) {
      // `secrets.protection: unavailable` (Linux without key store) makes set fail.
      return {
        ok: false,
        source: (await resolveKey(orca)).source,
        error: `El secret store no está disponible (${err instanceof Error ? err.message : String(err)}). Usa la variable de entorno NAN_API_KEY.`,
      }
    }
    orca.log('api key guardada en el secret store (secrets:own)')
    const { source } = await resolveKey(orca)
    void refresh(orca, { force: true }).catch((err) =>
      orca.log(`refresh post-key falló: ${String(err)}`),
    )
    return { ok: true, source }
  })

  orca.panels.handle('key.status', async () => ({ source: (await resolveKey(orca)).source }))

  orca.panels.handle('models.intel', async () => ({ rows: await buildIntel(orca) }))

  orca.panels.handle('usage.windows', async () => fetchWindows(orca))

  orca.panels.handle('usage.compare', async () => fetchCompare(orca))

  orca.panels.handle('agent.launchWithModel', async ({ agent, model, prompt }) => {
    // Strict validation before arming/injecting: agent against allowlist and modelId against
    // regex (los ids pueden venir del /v1/usage remoto, incl. baseUrl custom).
    if (!isLaunchAgent(agent)) return { ok: false, error: `Agente no soportado: ${agent}` }
    if (!isValidModelId(model)) return { ok: false, error: 'modelId inválido (allowlist estricta)' }
    const ctx = (await orca.host.call('workspace.readContext', {})) as { workspaceId?: string } | null
    const workspaceId = ctx?.workspaceId ?? null
    if (!workspaceId) return { ok: false, error: 'No hay workspace enfocado en Orca; abre uno y reintenta.' }
    pendingArm = { agent, model, workspaceId, at: Date.now() }
    try {
      const res = (await orca.host.call('agent.launch', {
        workspaceId,
        agent,
        prompt: prompt ?? `Trabaja con el modelo ${model} (recomendado por NaN Usage para esta tarea).`,
      })) as { terminalId: string }
      orca.log(`agent.launch ${agent} con modelo ${model} → terminal ${res.terminalId}`)
      return { ok: true, terminalId: res.terminalId }
    } catch (err) {
      pendingArm = null
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  // Inyecta el modelo recomendado en el lanzamiento armado (consume el arm una sola vez).
  orca.hooks.on('agent.launch.before', (event, next) => {
    const applied = applyArm(event, pendingArm, null)
    if (!applied) return
    pendingArm = null
    orca.log(`agent.launch.before: inyectado modelo para ${event.agent}`)
    return next({ ...event, env: applied.env, command: applied.command })
  })

  // Orca ecosystem integration: when an agent finishes, refresh credits and fire
  // alerts if it crossed thresholds while working (rub3n88/orca-nan pattern).
  orca.events.on('agent.status.changed', (payload) => {
    const state = (payload as { state?: string }).state
    if (state !== 'done') return
    orca.log('agent.status.changed=done → refresh de créditos')
    void refresh(orca, { force: true }).catch((err) =>
      orca.log(`refresh post-agent falló: ${err instanceof Error ? err.message : String(err)}`),
    )
  })

  // Initial refresh (reuses valid fresh cache; errors and stale cache are
  // refreshed) plus periodic refresh per `refreshMinutes`; changing any setting
  // se re-arra el intervalo y se refresca (p. ej. al cambiar `baseUrl`).
  void armInterval(orca).catch((err) => orca.log(`armInterval falló: ${String(err)}`))
  void refresh(orca).catch((err) => orca.log(`refresh inicial falló: ${String(err)}`))
  orca.settings.onDidChange(() => {
    void armInterval(orca).catch((err) => orca.log(`armInterval falló: ${String(err)}`))
    void refresh(orca, { force: true }).catch((err) =>
      orca.log(`refresh post-settings falló: ${String(err)}`),
    )
  })
}

export function deactivate(): void {
  if (timer) clearInterval(timer)
  timer = undefined
}