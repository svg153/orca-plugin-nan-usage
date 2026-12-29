// Inteligencia de modelos de NaN Builders: coste, casos de uso, tier de calidad y badges.
//
// Fuentes (públicas, sin clave), curadas a mano y fechadas — no se inventan en runtime:
//  - https://nan.builders/model-guide  → rates cr/1M (input/cached/output), badges ZDR/EXT,
//    descripción de caso de uso y notas de calidad/precio comparado.
//  - https://nan.builders/credits      → semántica de créditos y packs.
//  - /v1/models (API)                  → capacidades reales (vision, reasoning, tool calling…).
//  - models.dev (worker, en vivo)      → precio USD de referencia para cost-comparison.
// Los rates que no publica la guía quedan null y el coste efectivo se calcula del usage real.
// Revisar cuando NaN publique modelos nuevos: añadir fila aquí (el recommender los recoge solo).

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
  code: 'Código',
  agents: 'Agentes / tools',
  planner: 'Planificador / orquestador',
  reasoning: 'Razonamiento duro',
  'cheap-fast': 'Volumen / barato-rápido',
  vision: 'Visión',
  'long-doc': 'Documentos largos',
  everyday: 'Día a día',
}

export type ModelIntel = {
  id: string
  name: string
  useCases: UseCase[]
  /** 1 = frontera … 4 = económico. Curado de las notas de calidad de model-guide. */
  tier: 1 | 2 | 3 | 4
  /** cr/1M tokens; null = no publicado (se usa coste efectivo del usage). */
  inputCr: number | null
  cachedCr: number | null
  outputCr: number | null
  zdr: boolean
  ext: boolean
  free: boolean
  blurb: string
}

/** Snapshot curado 2026-12-29 desde nan.builders/model-guide + /credits. */
export const MODEL_INTEL: ModelIntel[] = [
  { id: 'qwen4-35b-a3b', name: 'Qwen4 35B A3B', useCases: ['code', 'agents', 'cheap-fast'], tier: 3, inputCr: 0, cachedCr: 0, outputCr: 0, zdr: true, ext: false, free: true, blurb: 'Code y agentes · 262K · no gasta créditos (default de Pi).' },
  { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash', useCases: ['code', 'agents', 'everyday', 'cheap-fast'], tier: 3, inputCr: 10.5, cachedCr: 0.21, outputCr: 42, zdr: true, ext: false, free: false, blurb: 'Generalista y coding rápido, 1M. Cache muy barato (0.21 cr/1M).' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', useCases: ['reasoning', 'code', 'planner'], tier: 2, inputCr: 86.13, cachedCr: 2.87, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Razonamiento y code; ~29% más barato que Qwen3.8 Max en mix equilibrado.' },
  { id: 'qwen4-max', name: 'Qwen4 Max', useCases: ['reasoning', 'agents', 'code', 'planner'], tier: 1, inputCr: 70.65, cachedCr: 3.55, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Flagship Qwen4 para razonamiento duro, agentes y coding, 1M.' },
  { id: 'qwen3.8-max', name: 'Qwen3.8 Max', useCases: ['reasoning', 'agents', 'planner'], tier: 1, inputCr: 120, cachedCr: 15, outputCr: null, zdr: true, ext: true, free: false, blurb: 'El Qwen3.8 grande; el más caro por token (~41M tok/1000 cr).' },
  { id: 'qwen3.8-flash', name: 'Qwen3.8 Flash', useCases: ['everyday', 'cheap-fast', 'vision'], tier: 3, inputCr: 10.13, cachedCr: 1.08, outputCr: 31.73, zdr: true, ext: false, free: false, blurb: 'Qwen rápido para día a día, 1M.' },
  { id: 'glm5.3', name: 'GLM 5.3', useCases: ['code', 'agents', 'reasoning'], tier: 2, inputCr: 56.35, cachedCr: 10.47, outputCr: 177.1, zdr: true, ext: false, free: false, blurb: 'Salto de calidad dentro de GLM, ~8.6x el precio del Flash.' },
  { id: 'glm5.3-flash', name: 'GLM 5.3 Flash', useCases: ['agents', 'code', 'cheap-fast'], tier: 3, inputCr: 6.56, cachedCr: 1.31, outputCr: 21.88, zdr: true, ext: false, free: false, blurb: 'GLM rápido para agentes y code; input más barato del cluster tras Mimo.' },
  { id: 'glm5.4', name: 'GLM 5.4', useCases: ['reasoning', 'code', 'agents'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: true, ext: true, free: false, blurb: 'GLM frontier (provider externo).' },
  { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro', useCases: ['reasoning', 'agents', 'code', 'planner'], tier: 1, inputCr: 100, cachedCr: 10, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Frontera Moonshot para razonamiento, agentes y code, 1M.' },
  { id: 'hy4', name: 'Hunyuan 4', useCases: ['long-doc', 'agents', 'vision'], tier: 2, inputCr: 41.7, cachedCr: 2.1, outputCr: null, zdr: true, ext: true, free: false, blurb: 'El grande más barato en los 3 escenarios; pensado para documentos largos.' },
  { id: 'hy4-flash', name: 'Hunyuan 4 Flash', useCases: ['cheap-fast', 'everyday', 'vision'], tier: 3, inputCr: 10.5, cachedCr: 0.21, outputCr: null, zdr: true, ext: true, free: false, blurb: 'Hunyuan rápido, 1M.' },
  { id: 'mimo-v2.6-flash', name: 'MiMo V2.6 Flash', useCases: ['cheap-fast', 'everyday', 'vision'], tier: 4, inputCr: 7, cachedCr: 0.14, outputCr: 14, zdr: true, ext: true, free: false, blurb: 'El más barato en los 3 escenarios; imbatible generando output (14 cr/1M). ~1666M tok/1000 cr.' },
  { id: 'gemma4', name: 'Gemma 4', useCases: ['everyday', 'vision', 'cheap-fast'], tier: 4, inputCr: 0, cachedCr: 0, outputCr: 0, zdr: true, ext: false, free: true, blurb: 'Chat y visión · 262K · no gasta créditos.' },
  { id: 'qwen3.6', name: 'Qwen 3.6', useCases: ['everyday', 'cheap-fast'], tier: 4, inputCr: 0, cachedCr: 0, outputCr: 0, zdr: true, ext: false, free: true, blurb: 'No gasta créditos.' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', useCases: ['reasoning', 'code', 'planner'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Frontera Anthropic (provider externo).' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', useCases: ['code', 'agents', 'everyday'], tier: 2, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Equilibrio Anthropic (provider externo).' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', useCases: ['cheap-fast', 'everyday'], tier: 3, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Rápido Anthropic (provider externo).' },
  { id: 'gpt-6-astra', name: 'GPT-6 Astra', useCases: ['reasoning', 'planner'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'Frontera OpenAI (provider externo).' },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', useCases: ['reasoning', 'code'], tier: 1, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'OpenAI (provider externo).' },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', useCases: ['everyday', 'code'], tier: 2, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'OpenAI (provider externo).' },
  { id: 'minimax-h3', name: 'MiniMax H3', useCases: ['everyday', 'long-doc'], tier: 2, inputCr: null, cachedCr: null, outputCr: null, zdr: false, ext: true, free: false, blurb: 'MiniMax (provider externo).' },
]

export function intelFor(id: string): ModelIntel | undefined {
  return MODEL_INTEL.find((m) => m.id === id)
}

/** Coste efectivo observado (cr/1M tokens) del usage real; null si no hay tokens. */
export function effectiveCrPer1M(credits: number, totalTokens: number): number | null {
  if (totalTokens <= 0) return null
  return (credits / totalTokens) * 1_000_000
}

/** Blend publicado input/cached/output (ponderación típica 60/30/10) para comparar sin usage. */
export function publishedBlendCr(m: ModelIntel): number | null {
  if (m.inputCr === null || m.outputCr === null) return null
  const cached = m.cachedCr ?? m.inputCr
  return m.inputCr * 0.6 + cached * 0.3 + m.outputCr * 0.1
}

/** Breakdown de créditos estimado (new input / cache / responses) con los rates publicados,
 *  como el «Usage breakdown» del dashboard oficial. cacheHitRate = cached/prompt. */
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

/** Precios de lista de referencia (USD/1M tokens) para cost-comparison, estilo dashboard oficial.
 *  Fuente: models.dev / pricing público de cada vendor; estimación sin descuentos de cache. */
export const COST_REFERENCE: Array<{ provider: string; model: string; inputUsd: number; outputUsd: number }> = [
  { provider: 'Anthropic', model: 'Claude Opus 4.5', inputUsd: 5, outputUsd: 25 },
  { provider: 'Anthropic', model: 'Claude Sonnet 4.5', inputUsd: 3, outputUsd: 15 },
  { provider: 'OpenAI', model: 'GPT-5', inputUsd: 1.25, outputUsd: 10 },
  { provider: 'OpenAI', model: 'GPT-5 mini', inputUsd: 0.25, outputUsd: 2 },
  { provider: 'Google', model: 'Gemini 2.5 Pro', inputUsd: 1.25, outputUsd: 10 },
  { provider: 'Google', model: 'Gemini 2.5 Flash', inputUsd: 0.3, outputUsd: 2.5 },
]

/** Coste estimado en USD de nuestro uso (prompt/completion) a precios de lista de otro vendor. */
export function estimateUsd(promptTokens: number, completionTokens: number, inputUsd: number, outputUsd: number): number {
  return (promptTokens / 1_000_000) * inputUsd + (completionTokens / 1_000_000) * outputUsd
}

export type RankedModel = ModelIntel & {
  effectiveCr: number | null
  blendCr: number | null
  usedCredits: number
  totalTokens: number
}

/** Recomendador: para un caso de uso, ordena por (tier asc, coste efectivo asc, blend asc).
 *  Los free van primero dentro de su tier porque no consumen el pool. */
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