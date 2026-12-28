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
}

declare module 'orca' {
  interface PluginRequests {
    /** Latest snapshot: the cache when fresh, otherwise a fresh fetch. */
    'usage.get': { output: NanUsageSnapshot }
    /** Force a fetch from `/v1/usage`, refresh the status bar item and answer. */
    'usage.refresh': { output: NanUsageSnapshot }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel whenever the snapshot changes. */
    'usage.changed': { snapshot: NanUsageSnapshot }
  }
}