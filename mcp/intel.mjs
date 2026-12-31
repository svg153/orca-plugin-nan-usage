// Minimal curated intel for the MCP server (subset of src/model-intel.ts).
// Source: nan.builders/model-guide (2026-12-29). Keep in sync with the worker.
export const USE_CASES = ['code', 'agents', 'planner', 'reasoning', 'cheap', 'vision', 'docs', 'everyday']

export const MODEL_INTEL = [
  { id: 'qwen4-35b-a3b', name: 'Qwen4 35B A3B', useCases: ['code', 'agents', 'everyday'], tier: 2, free: true, blurb: 'Fast everyday coder; free tier.' },
  { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash', useCases: ['code', 'cheap', 'everyday'], tier: 3, free: false, blurb: 'Volume cheap-fast workhorse.' },
  { id: 'qwen4-max', name: 'Qwen4 Max', useCases: ['reasoning', 'agents', 'code', 'planner'], tier: 1, free: false, blurb: 'Flagship for hard reasoning and agents.' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', useCases: ['reasoning', 'code'], tier: 2, free: false, blurb: 'Reasoning & code, cheaper than Qwen Max.' },
  { id: 'glm5.3-flash', name: 'GLM 5.3 Flash', useCases: ['cheap', 'everyday'], tier: 3, free: false, blurb: 'Budget volume model.' },
  { id: 'kimi-k2.5', name: 'Kimi K2.5', useCases: ['docs', 'reasoning'], tier: 2, free: false, blurb: 'Long documents & reasoning.' },
  { id: 'qwen4-vl-plus', name: 'Qwen4 VL Plus', useCases: ['vision'], tier: 2, free: false, blurb: 'Vision: screenshots, charts, UI.' },
]

export function recommendFor(useCase, rows) {
  const matching = rows.filter((r) => r.useCases.includes(useCase))
  const sorted = [...matching].sort((a, b) => {
    if (a.free !== b.free) return a.free ? -1 : 1
    if (a.tier !== b.tier) return a.tier - b.tier
    return 0
  })
  return sorted.length ? sorted : rows
}