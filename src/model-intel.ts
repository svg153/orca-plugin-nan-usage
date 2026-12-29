// NaN Builders model intelligence: cost, use cases, quality tier and badges.
//
// Sources (public, key-free), hand-curated and dated — never invented at runtime:
//  - https://nan.builders/model-guide  → cr/1M rates (input/cached/output), ZDR/EXT badges,
//    use-case description and comparative quality/price notes.
//  - https://nan.builders/credits      → credit & pack semantics.
//  - /v1/models (API)                  → real capabilities (vision, reasoning, tool calling…).
//  - models.dev (worker, live)         → reference USD price for cost comparison.
// Rates the guide doesn't publish stay null; effective cost is computed from real usage.
// Revisit when NaN ships new models: add a row here (the recommender picks it up automatically).

export type UseCase =
  | 'code'
  | 'agents'
  | 'planner'
  | 'reasoning'
  | 'cheap-fast'
  | 'vision'
  | 'long-doc'
  | 'everyday'

export const USE_CASE_LABEL: Record<UseCase, string> = {
  code: 'Code',
  agents: 'Agents / tools',
  planner: 'Planner / orchestrator',
  reasoning: 'Hard reasoning',
  'cheap-fast': 'Volume / cheap-fast',
  vision: 'Vision',
  'long-doc': 'Long documents',
  everyday: 'Everyday',
}

export type ModelIntel = {
  id: string
  name: string
  useCases: UseCase[]
  /** 1 = frontier … 4 = budget. Curated from model-guide quality notes. */
  tier: 1 | 2 | 3 | 4
  /** cr/1M tokens; null = unpublished (effective cost from usage is used). */
  inputCr: number | null
  cachedCr: number | null
  outputCr: number | null
  zdr: boolean
  ext: boolean
  free: boolean
  blurb: string
  /** Capabilities reported live by /v1/models (optional: curated rows may lack them). */
  vision?: boolean
  reasoning?: boolean
  tools?: boolean
  /** Context window reported by /v1/models (null when unknown). */
  contextWindow?: number | null
}

/** Snapshot curated 2026-12-29 from nan.builders/model-guide + /credits. */
export const MODEL_INTEL: ModelIntel[] = [
  { id: 'qwen4-35b-a3b', name: 'Qwen4 35B A3B', useCases: ['code', 'agents', 'cheap-fast'], tier: 3, inputCr: 0, cachedCr: 0, outputCr: 0, zdr: true, ext: false, free: true, blurb: 'Code & agents · 262K · spends no credits (Pi default).' },
  { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash', useCases: ['code', 'agents', 'everyday', 'cheap-fast'], tier: 3, inputCr: 10.5, cachedCr: 0.21, outputCr: 42, zdr: true, ext: false, free: false, blurb: 'Fast general-purpose & coding, 1M. Very cheap cache (0.21 cr/1M).' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', useCases: ['reasoning', 'code', 'planner'], tier: 2, inputCr: 86.13, cachedCr: 2.87, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Reasoning & code; ~29% cheaper than Qwen3.8 Max on a balanced mix.' },
  { id: 'qwen4-max', name: 'Qwen4 Max', useCases: ['reasoning', 'agents', 'code', 'planner'], tier: 1, inputCr: 70.65, cachedCr: 3.55, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Qwen4 flagship for hard reasoning, agents & coding, 1M.' },
  { id: 'qwen3.8-max', name: 'Qwen3.8 Max', useCases: ['reasoning', 'agents', 'planner'], tier: 1, inputCr: 120, cachedCr: 15, outputCr: null, zdr: true, ext: true, free: false, blurb: 'The large Qwen3.8; most expensive per token (~41M tok/1000 cr).' },
  { id: 'qwen3.8-flash', name: 'Qwen3.8 Flash', useCases: ['everyday', 'cheap-fast', 'vision'], tier: 3, inputCr: 10.13, cachedCr: 1.08, outputCr: 31.73, zdr: true, ext: false, free: false, blurb: 'Fast Qwen for everyday tasks, 1M.' },
  { id: 'glm5.3', name: 'GLM 5.3', useCases: ['code', 'agents', 'reasoning'], tier: 2, inputCr: 56.35, cachedCr: 10.47, outputCr: 177.1, zdr: true, ext: false, free: false, blurb: 'Quality jump within GLM, ~8.6x the Flash price.' },
  { id: 'glm5.3-flash', name: 'GLM 5.3 Flash', useCases: ['agents', 'code', 'cheap-fast'], tier: 3, inputCr: 6.56, cachedCr: 1.31, outputCr: 21.88, zdr: true, ext: false, free: false, blurb: 'Fast GLM for agents & code; cheapest input in the cluster after Mimo.' },
  { id: 'glm5.4', name: 'GLM 5.4', useCases: ['reasoning', 'code', 'agents'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: true, ext: true, free: false, blurb: 'GLM frontier (external provider).' },
  { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro', useCases: ['reasoning', 'agents', 'code', 'planner'], tier: 1, inputCr: 100, cachedCr: 10, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Moonshot frontier for reasoning, agents & code, 1M.' },
  { id: 'hy4', name: 'Hunyuan 4', useCases: ['long-doc', 'agents', 'vision'], tier: 2, inputCr: 41.7, cachedCr: 2.1, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Cheapest large model in all 3 scenarios; built for long documents.' },
  { id: 'hy4-flash', name: 'Hunyuan 4 Flash', useCases: ['cheap-fast', 'everyday', 'vision'], tier: 3, inputCr: 10.5, cachedCr: 0.21, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Fast Hunyuan, 1M.' },
  { id: 'mimo-v2.6-flash', name: 'MiMo V2.6 Flash', useCases: ['cheap-fast', 'everyday', 'vision'], tier: 4, inputCr: 7, cachedCr: 0.14, outputCr: 14, zdr: true, ext: true, free: false, blurb: 'Cheapest in all 3 scenarios; unbeatable output (14 cr/1M). ~1666M tok/1000 cr.' },
  { id: 'gemma4', name: 'Gemma 4', useCases: ['everyday', 'vision', 'cheap-fast'], tier: 4, inputCr: 0, cachedCr: 0, outputCr: 0, zdr: true, ext: false, free: true, blurb: 'Chat & vision · 262K · spends no credits.' },
  { id: 'qwen3.6', name: 'Qwen 3.6', useCases: ['everyday', 'cheap-fast'], tier: 4, inputCr: 0, cachedCr: 0, outputCr: 0, zdr: true, ext: false, free: true, blurb: 'Spends no credits.' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', useCases: ['reasoning', 'code', 'planner'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Anthropic frontier (external provider).' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', useCases: ['code', 'agents', 'everyday'], tier: 2, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Anthropic balance (external provider).' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', useCases: ['cheap-fast', 'everyday'], tier: 3, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Fast Anthropic (external provider).' },
  { id: 'gpt-6-astra', name: 'GPT-6 Astra', useCases: ['reasoning', 'planner'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'OpenAI frontier (external provider).' },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', useCases: ['reasoning', 'code'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'OpenAI (external provider).' },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', useCases: ['everyday', 'code'], tier: 2, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'OpenAI (external provider).' },
  { id: 'minimax-h3', name: 'MiniMax H3', useCases: ['everyday', 'long-doc'], tier: 2, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'MiniMax (external provider).' },
]

export function intelFor(id: string): ModelIntel | undefined {
  return MODEL_INTEL.find((m) => m.id === id)
}

/** Observed effective cost (cr/1M tokens) from real usage; null when no tokens. */
export function effectiveCrPer1M(credits: number, totalTokens: number): number | null {
  if (totalTokens <= 0) return null
  return (credits / totalTokens) * 1_000_000
}

/** Published input/cached/output blend (typical 60/30/10 weighting) to compare without usage. */
export function publishedBlendCr(m: ModelIntel): number | null {
  if (m.inputCr === null || m.outputCr === null) return null
  const cached = m.cachedCr ?? m.inputCr
  return m.inputCr * 0.6 + cached * 0.3 + m.outputCr * 0.1
}

/** Estimated credit breakdown (new input / cache / responses) using published rates,
 *  like the official dashboard's «Usage breakdown». cacheHitRate = cached/prompt. */
export function estimateBreakdown(
  rows: Array<{ model: string; promptTokens: number; completionTokens: number; cachedTokens: number }>,
): { newInputCr: number; cacheCr: number; responseCr: number; cacheHitRate: number | null } {
  let newInputCr = 0
  let cacheCr = 0
  let responseCr = 0
  let prompt = 0
  let cached = 0
  for (const r of rows) {
    const intel = intelFor(r.model)
    prompt += r.promptTokens
    cached += r.cachedTokens
    if (!intel || intel.inputCr === null) continue
    const cachedRate = intel.cachedCr ?? intel.inputCr
    const outCr = intel.outputCr ?? intel.inputCr
    newInputCr += ((r.promptTokens - r.cachedTokens) / 1_000_000) * intel.inputCr
    cacheCr += (r.cachedTokens / 1_000_000) * cachedRate
    responseCr += (r.completionTokens / 1_000_000) * outCr
  }
  return { newInputCr, cacheCr, responseCr, cacheHitRate: prompt > 0 ? cached / prompt : null }
}

/** Reference list prices (USD/1M tokens) for cost comparison, official-dashboard style.
 *  Source: models.dev / each vendor's public pricing; estimate without cache discounts. */
export const COST_REFERENCE: Array<{ provider: string; model: string; inputUsd: number; outputUsd: number }> = [
  { provider: 'Anthropic', model: 'Claude Opus 4.5', inputUsd: 5, outputUsd: 25 },
  { provider: 'Anthropic', model: 'Claude Sonnet 4.5', inputUsd: 3, outputUsd: 15 },
  { provider: 'OpenAI', model: 'GPT-5', inputUsd: 1.25, outputUsd: 10 },
  { provider: 'OpenAI', model: 'GPT-5 mini', inputUsd: 0.25, outputUsd: 2 },
  { provider: 'Google', model: 'Gemini 2.5 Pro', inputUsd: 1.25, outputUsd: 10 },
  { provider: 'Google', model: 'Gemini 2.5 Flash', inputUsd: 0.3, outputUsd: 2.5 },
]

/** Estimated USD cost of our usage (prompt/completion) at another vendor's list prices. */
export function estimateUsd(promptTokens: number, completionTokens: number, inputUsd: number, outputUsd: number): number {
  return (promptTokens / 1_000_000) * inputUsd + (completionTokens / 1_000_000) * outputUsd
}

export type RankedModel = ModelIntel & {
  effectiveCr: number | null
  blendCr: number | null
  usedCredits: number
  totalTokens: number
}

/** Recommender: for a use case, sort by (tier asc, effective cost asc, blend asc).
 *  Free models go first within their tier because they don't consume the pool. */
export function recommendFor(
  useCase: UseCase,
  rows: RankedModel[],
): RankedModel[] {
  return rows
    .filter((r) => r.useCases.includes(useCase))
    .sort((a, b) => {
      if (a.free !== b.free) return a.free ? -1 : 1
      if (a.tier !== b.tier) return a.tier - b.tier
      const ca = a.effectiveCr ?? a.blendCr ?? Number.POSITIVE_INFINITY
      const cb = b.effectiveCr ?? b.blendCr ?? Number.POSITIVE_INFINITY
      return ca - cb
    })
}