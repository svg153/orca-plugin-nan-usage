// Inteligencia de modelos: ranking, recomendador por caso de uso, breakdown y cost-comparison.
import { assert, test } from 'orca/testing'
import {
  MODEL_INTEL,
  effectiveCrPer1M,
  publishedBlendCr,
  recommendFor,
  estimateBreakdown,
  estimateUsd,
  intelFor,
  type RankedModel,
} from './model-intel'

function row(id: string, over: Partial<RankedModel> = {}): RankedModel {
  const base = intelFor(id)!
  return {
    ...base,
    effectiveCr: null,
    blendCr: publishedBlendCr(base),
    usedCredits: 0,
    totalTokens: 0,
    ...over,
  }
}

test('effectiveCrPer1M and publishedBlendCr compute cost figures', () => {
  assert.equal(effectiveCrPer1M(10, 1_000_000), 10)
  assert.equal(effectiveCrPer1M(0, 0), null)
  const mimo = intelFor('mimo-v2.6-flash')!
  // 7*0.6 + 0.14*0.3 + 14*0.1 = 4.2+0.042+1.4 = 5.642
  assert.ok(Math.abs((publishedBlendCr(mimo) ?? 0) - 5.642) < 1e-9)
  assert.equal(publishedBlendCr(intelFor('glm5.4')!), null) // rates no publicados
})

test('recommendFor puts free first, then quality tier, then cost', () => {
  const rows = [
    row('qwen4-max'),
    row('qwen4-35b-a3b'), // free, code
    row('deepseek-v4-flash'),
    row('mimo-v2.6-flash'),
  ]
  const code = recommendFor('code', rows)
  assert.equal(code[0].id, 'qwen4-35b-a3b') // free primero
  assert.ok(code.every((r) => r.useCases.includes('code')))
  const planner = recommendFor('planner', rows)
  assert.equal(planner[0].id, 'qwen4-max') // tier 1 entre los no-free de planner
})

test('estimateBreakdown splits credits and computes cache hit rate', () => {
  const b = estimateBreakdown([
    { model: 'mimo-v2.6-flash', promptTokens: 1_000_000, completionTokens: 1_000_000, cachedTokens: 500_000 },
  ])
  // new input 0.5M*7=3.5 ; cache 0.5M*0.14=0.07 ; output 1M*14=14
  assert.ok(Math.abs(b.newInputCr - 3.5) < 1e-9)
  assert.ok(Math.abs(b.cacheCr - 0.07) < 1e-9)
  assert.ok(Math.abs(b.responseCr - 14) < 1e-9)
  assert.equal(b.cacheHitRate, 0.5)
})

test('estimateUsd prices our tokens at another vendor list rate', () => {
  assert.equal(estimateUsd(1_000_000, 1_000_000, 3, 15), 18)
})

test('every catalog model has use cases and a tier', () => {
  for (const m of MODEL_INTEL) {
    assert.ok(m.useCases.length > 0, m.id)
    assert.ok(m.tier >= 1 && m.tier <= 4, m.id)
  }
})