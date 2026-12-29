// Helpers puros de la vista HTML: paleta, columnas apiladas, paths SVG, donut, escape.
import { assert, test } from 'orca/testing'
import { areaPaths, colorsFor, donut, esc, stacksFor, MODEL_COLORS, OTHER_COLOR, projection, historyCsv } from './view'
import type { HistoryDay } from './format'

const history: HistoryDay[] = [
  {
    date: '2026-12-27',
    credits: 100,
    parts: [
      { model: 'a', credits: 60 },
      { model: 'b', credits: 30 },
      { model: 'z', credits: 10 },
    ],
  },
  { date: '2026-12-28', credits: 50, parts: [{ model: 'a', credits: 50 }] },
]

test('colorsFor ranks models globally and assigns the brand ramp first', () => {
  const colors = colorsFor(history)
  assert.equal(colors.get('a'), MODEL_COLORS[0])
  assert.equal(colors.get('b'), MODEL_COLORS[1])
  assert.equal(colors.get('z'), MODEL_COLORS[2])
})

test('models beyond the palette fall into «otros»', () => {
  const many: HistoryDay[] = [
    {
      date: '2026-12-01',
      credits: 100,
      parts: Array.from({ length: 10 }, (_, i) => ({ model: `m${i}`, credits: 100 - i })),
    },
  ]
  const colors = colorsFor(many)
  assert.equal(colors.size, MODEL_COLORS.length)
  assert.equal(colors.get('m9'), undefined)
  const segs = stacksFor(many, colors)[0].segs
  const other = segs[segs.length - 1]
  assert.equal(other.model, 'otros')
  assert.equal(other.color, OTHER_COLOR)
})

test('stacksFor scales columns to the max day and shares within a day', () => {
  const stacks = stacksFor(history, colorsFor(history))
  assert.equal(stacks[0].heightPct, 100)
  assert.equal(stacks[1].heightPct, 50)
  const segs = stacks[0].segs
  assert.equal(segs.length, 3) // a, b, z (los tres entran en la paleta)
  assert.equal(segs[0].model, 'a')
  assert.equal(segs[0].sharePct, 60)
  assert.equal(segs[2].model, 'z')
  assert.equal(segs[2].credits, 10)
})

test('areaPaths builds a line and a closed area within the viewBox', () => {
  const { line, area } = areaPaths([0, 5, 10], 300, 56)
  assert.ok(line.startsWith('M0.00,'))
  assert.ok(line.includes('L300.00,'))
  assert.ok(area.endsWith('L300,56 L0,56 Z'))
  assert.deepEqual(areaPaths([], 300, 56), { line: '', area: '' })
})

test('donut clamps percent and computes the arc dash', () => {
  const d = donut(50, 48)
  assert.ok(Math.abs(d.circumference - 2 * Math.PI * 48) < 1e-9)
  assert.ok(Math.abs(d.dash - d.circumference / 2) < 1e-9)
  assert.equal(donut(150, 48).dash, donut(100, 48).dash)
  assert.equal(donut(-5, 48).dash, 0)
})

test('esc neutralizes HTML in model ids', () => {
  assert.equal(esc('<img src=x onerror=1>'), '&lt;img src=x onerror=1&gt;')
  assert.equal(esc('a&b"c\'d'), 'a&amp;b&quot;c&#39;d')
})

test('projection computes burn-rate, end-of-period forecast and days-to-exhaust', () => {
  const hist: HistoryDay[] = [
    { date: '2026-12-26', credits: 100, parts: [] },
    { date: '2026-12-27', credits: 100, parts: [] },
    { date: '2026-12-28', credits: 100, parts: [] },
  ]
  const credits = { used: 6000, remaining: 8000, allowance: 14000, periodEnd: '2027-01-01' }
  const pr = projection(hist, credits, new Date('2026-12-29T00:00:00Z'))
  assert.equal(pr.dailyAvg, 100)
  assert.equal(pr.daysLeft, 3)
  assert.equal(pr.projectedEnd, 6300)
  assert.equal(pr.projectedPct, 45)
  assert.equal(pr.exhaustInDays, 80)
  // sin ritmo → sin fecha de agotamiento
  const zero = projection([], credits, new Date('2026-12-29T00:00:00Z'))
  assert.equal(zero.dailyAvg, 0)
  assert.equal(zero.exhaustInDays, null)
})

test('historyCsv emits date,model,credits rows and quotes when needed', () => {
  const csv = historyCsv([
    { date: '2026-12-01', credits: 3, parts: [{ model: 'a', credits: 3 }] },
    { date: '2026-12-02', credits: 2, parts: [{ model: 'we,ird"x', credits: 2 }] },
  ])
  const lines = csv.split('\n')
  assert.equal(lines[0], 'date,model,credits')
  assert.equal(lines[1], '2026-12-01,a,3')
  assert.equal(lines[2], '2026-12-02,"we,ird""x",2')
})