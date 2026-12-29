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
  }
  interface PluginPanelEvents {
    /** Posted to every open panel whenever the snapshot changes. */
    'usage.changed': { snapshot: NanUsageSnapshot }
  }
}