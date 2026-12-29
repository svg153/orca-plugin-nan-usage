// Pure helpers for the panel HTML view: per-model palette, stacked columns,
// area and donut SVG paths. No DOM and no node:* → testable in Node and usable in the frame.
import { rankModels, type HistoryDay } from './format'
import type { NanUsageSnapshot } from './protocol'

/** Real per-model palette (the HTML frame gives free color, unlike components).
 *  NaN brand ramp first (violet/cyan/magenta), then green/amber/blue/red/lime.
 *  Medium saturation to read well in light and dark. */
export const MODEL_COLORS = [
  '#8b5cf6', // violet (brand)
  '#06b6d4', // cyan (brand)
  '#d946ef', // magenta (brand)
  '#22c55e', // green
  '#f59e0b', // amber
  '#3b82f6', // blue
  '#ef4444', // red
  '#84cc16', // lime
]
export const OTHER_COLOR = '#94a3b8' // slate for «other»

/** model → color by global credit ranking; the rest falls into «other». */
export function colorsFor(history: HistoryDay[]): Map<string, string> {
  const ranked = rankModels(history, MODEL_COLORS.length)
  return new Map(ranked.map((m, i) => [m, MODEL_COLORS[i]]))
}

export type StackSeg = { model: string; color: string; credits: number; sharePct: number }
export type StackDay = { date: string; total: number; heightPct: number; segs: StackSeg[] }

/** Stacked columns: column height = total/max; within, each model its share. */
export function stacksFor(history: HistoryDay[], colors: Map<string, string>): StackDay[] {
  const max = Math.max(...history.map((d) => d.credits), 1)
  return history.map((d) => {
    const total = d.credits
    const segs: StackSeg[] = []
    let rest = 0
    for (const p of d.parts ?? []) {
      const color = colors.get(p.model)
      if (color) segs.push({ model: p.model, color, credits: p.credits, sharePct: total > 0 ? (p.credits / total) * 100 : 0 })
      else rest += p.credits
    }
    if (rest > 0) {
      segs.push({ model: 'otros', color: OTHER_COLOR, credits: rest, sharePct: total > 0 ? (rest / total) * 100 : 0 })
    }
    return { date: d.date, total, heightPct: (total / max) * 100, segs }
  })
}

/** SVG line + closed area path for daily totals (w×h, inverted y axis). */
export function areaPaths(values: number[], w: number, h: number): { line: string; area: string } {
  if (values.length === 0) return { line: '', area: '' }
  const max = Math.max(...values, 1)
  const step = values.length > 1 ? w / (values.length - 1) : 0
  const pts = values.map((v, i) => {
    const x = values.length > 1 ? i * step : w / 2
    const y = h - (v / max) * (h - 2) - 1
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })
  const line = `M${pts.join(' L')}`
  const area = `${line} L${w},${h} L0,${h} Z`
  return { line, area }
}

/** Credit donut: circumference and dash for the consumed arc. */
export function donut(pct: number, r: number): { circumference: number; dash: number } {
  const circumference = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(100, pct))
  return { circumference, dash: (clamped / 100) * circumference }
}

/** Escape text for innerHTML (model ids come from the API). */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
}

export type Projection = {
  dailyAvg: number
  daysLeft: number
  projectedEnd: number
  projectedPct: number | null
  exhaustInDays: number | null
}

/** Burn-rate: recent average pace and projection to period close / exhaustion. */
export function projection(
  history: HistoryDay[],
  credits: { used: number; remaining: number; allowance: number; periodEnd: string },
  now: Date = new Date(),
): Projection {
  const days = history.length
  const dailyAvg = days > 0 ? history.reduce((a, d) => a + d.credits, 0) / days : 0
  const end = Date.parse(`${credits.periodEnd}T00:00:00Z`)
  const daysLeft = Number.isFinite(end) ? Math.max(0, Math.ceil((end - now.getTime()) / 86_400_000)) : 0
  const projectedEnd = credits.used + dailyAvg * daysLeft
  const projectedPct = credits.allowance > 0 ? Math.round((projectedEnd / credits.allowance) * 100) : null
  const exhaustInDays = dailyAvg > 0 ? Math.floor(credits.remaining / dailyAvg) : null
  return { dailyAvg, daysLeft, projectedEnd, projectedPct, exhaustInDays }
}

/** CSV of the day×model breakdown for export (orca.files.saveAs). */
export function historyCsv(history: HistoryDay[]): string {
  const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const lines = ['date,model,credits']
  for (const d of history) {
    for (const p of d.parts ?? []) {
      lines.push(`${cell(d.date)},${cell(p.model)},${p.credits}`)
    }
  }
  return lines.join('\n')
}