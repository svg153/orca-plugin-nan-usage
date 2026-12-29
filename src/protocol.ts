// El contrato panel <-> worker, declarado una vez: src/panel.tsx y src/worker.ts lo leen ambos.
export {}

/** Snapshot de uso de NaN Builders que el worker obtiene de `GET /v1/usage`. */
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
  /** Créditos por día de la ventana (últimos días), ascendente, con el desglose por modelo. */
  history?: Array<{
    date: string
    credits: number
    parts: Array<{ model: string; credits: number }>
  }>
  /** True cuando no hay API key en ningún origen: la barra avisa y el panel guía. */
  missingKey?: boolean
  /** Tokens all-time (data.all_time) para la KPI card TOTAL. */
  allTimeTokens?: number
}

/** Fila de inteligencia de modelo: intel curada + capacidades + usage real. */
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

/** Ventanas 24h/30d + serie diaria×modelo de 30d para KPIs y multi-línea. */
export interface WindowsPayload {
  ok: boolean
  error?: string
  h24?: { totalTokens: number; credits: number; apiRequests: number; cachedTokens: number; promptTokens: number; completionTokens: number }
  d30?: { totalTokens: number; credits: number; apiRequests: number; cachedTokens: number; promptTokens: number; completionTokens: number }
  /** serie 30d: date → model → tokens (para multi-línea). */
  series?: Array<{ date: string; parts: Array<{ model: string; tokens: number }> }>
}

declare module 'orca' {
  interface PluginRequests {
    /** Latest snapshot: the cache when fresh, otherwise a fresh fetch. */
    'usage.get': { output: NanUsageSnapshot }
    /** Force a fetch from `/v1/usage`, refresh the status bar item and answer. */
    'usage.refresh': { output: NanUsageSnapshot }
    /** Guarda la API key en el secret store del plugin (`secrets:own`). */
    'key.set': { input: { value: string }; output: { ok: boolean; source: string; error?: string } }
    /** De dónde obtiene el worker la API key ahora mismo. */
    'key.status': { output: { source: string } }
    /** Inteligencia de modelos: intel curada + capacidades /v1/models + usage real. */
    'models.intel': { output: { rows: IntelRow[] } }
    /** Ventanas 24h/30d + serie 30d (KPIs y multi-línea). */
    'usage.windows': { output: WindowsPayload }
    /** Lanza un agente existente ya configurado con el modelo recomendado (agent.launch + hook). */
    'agent.launchWithModel': {
      input: { agent: string; model: string; prompt?: string }
      output: { ok: boolean; terminalId?: string; error?: string }
    }
    /** Comparativa con el mes anterior y los 30 d previos (deltas de las KPIs). */
    'usage.compare': {
      output: { ok: boolean; prevMonthTokens?: number; prevMonthCredits?: number; prev30dTokens?: number }
    }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel whenever the snapshot changes. */
    'usage.changed': { snapshot: NanUsageSnapshot }
  }
}