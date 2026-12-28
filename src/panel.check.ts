// `orca plugin check` renders the panel once per scenario, each with the worker on a fresh
// host. Seed what the worker reads so check shows more than the first state.
import { defineCheck } from 'orca/testing'

const cached = {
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
    { model: 'qwen3.8-flash', totalTokens: 1100000000, apiRequests: 14499, credits: 1434 },
    { model: 'qwen4-max', totalTokens: 89500000, apiRequests: 1019, credits: 961 },
  ],
}

export default defineCheck({
  cached: { storage: { 'usage.cache': cached } },
})