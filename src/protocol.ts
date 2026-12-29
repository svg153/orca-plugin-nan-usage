// The panel <-> worker contract, declared once: read by both src/ui.ts and src/worker.ts.
export {}

/** NaN Builders usage snapshot the worker obtains from `GET /v1/usage`. */
export interface NanUsageSnapshot {
  ok: boolean
  error?: string
  /** ISO timestamp of when this snapshot was fetched. */
  fetchedAt: string
  credits?: {
    periodStart: string
    periodEnd: string
    allowance: number
    used: number
    remaining: number
    packCredits: number
    frozen: boolean
  }
  totals?: {
    totalTokens: number
    apiRequests: number
    credits: number
    cachedTokens: number
  }
  /** Per-model aggregates for the window, sorted by credits (desc). */
  byModel?: Array<{
    model: string
    totalTokens: number
    apiRequests: number
    credits: number
    promptTokens: number
    completionTokens: number
    cachedTokens: number
  }>
  /** Per-model credit limits as reported by `/v1/usage` (`credits.model_limits`). */
  modelLimits?: Array<{
    model: string
    usedCredits: number
    limitCredits: number | null
    limitReached: boolean
  }>
  /** Credits per day of the window (last days), ascending, with per-model breakdown. */
  history?: Array<{
    date: string
    credits: number
    parts: Array<{ model: string; credits: number }>
  }>
  /** True when no API key in any source: the bar warns and the panel guides. */
  missingKey?: boolean
  /** All-time tokens (data.all_time) for the TOTAL KPI card. */
  allTimeTokens?: number
}

/** Model intelligence row: curated intel + capabilities + real usage. */
export interface IntelRow {
  id: string
  name: string
  useCases: string[]
  tier: number
  inputCr: number | null
  cachedCr: number | null
  outputCr: number | null
  zdr: boolean
  ext: boolean
  free: boolean
  blurb: string
  effectiveCr: number | null
  blendCr: number | null
  usedCredits: number
  totalTokens: number
  contextWindow: number | null
  vision: boolean
  reasoning: boolean
  tools: boolean
}

/** 24h/30d windows + 30d day×model series for KPIs and multi-line. */
export interface WindowsPayload {
  ok: boolean
  error?: string
  h24?: { totalTokens: number; credits: number; apiRequests: number; cachedTokens: number; promptTokens: number; completionTokens: number }
  d30?: { totalTokens: number; credits: number; apiRequests: number; cachedTokens: number; promptTokens: number; completionTokens: number }
  /** 30d series: date → model → tokens (for multi-line). */
  series?: Array<{ date: string; parts: Array<{ model: string; tokens: number }> }>
}

declare module 'orca' {
  interface PluginRequests {
    /** Latest snapshot: the cache when fresh, otherwise a fresh fetch. */
    'usage.get': { output: NanUsageSnapshot }
    /** Force a fetch from `/v1/usage`, refresh the status bar item and answer. */
    'usage.refresh': { output: NanUsageSnapshot }
    /** Save the API key into the plugin secret store (`secrets:own`). */
    'key.set': { input: { value: string }; output: { ok: boolean; source: string; error?: string } }
    /** Where the worker currently gets the API key from. */
    'key.status': { output: { source: string } }
    /** Model intelligence: curated intel + /v1/models capabilities + real usage. */
    'models.intel': { output: { rows: IntelRow[] } }
    /** 24h/30d windows + 30d series (KPIs and multi-line). */
    'usage.windows': { output: WindowsPayload }
    /** Launch an existing agent pre-configured with the recommended model (agent.launch + hook). */
    'agent.launchWithModel': {
      input: { agent: string; model: string; prompt?: string }
      output: { ok: boolean; terminalId?: string; error?: string }
    }
    /** Comparison with previous month and previous 30 d (KPI deltas). */
    'usage.compare': {
      output: { ok: boolean; prevMonthTokens?: number; prevMonthCredits?: number; prev30dTokens?: number }
    }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel whenever the snapshot changes. */
    'usage.changed': { snapshot: NanUsageSnapshot }
  }
}