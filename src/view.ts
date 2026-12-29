// Helpers puros de la vista HTML del panel: paleta por modelo, columnas apiladas,
// paths SVG del área y del donut. Sin DOM y sin node:* → testeable en Node y usable en el frame.
import { rankModels, type HistoryDay } from './format'
import type { NanUsageSnapshot } from './protocol'

/** Paleta real por modelo (el frame HTML sí da color libre, a diferencia del components).
 *  Primero la rampa de marca de NaN (violeta/cian/magenta), luego verdes/ámbar/azul/rojo/lime.
 *  Saturation media para leer bien en light y dark. */
export const MODEL_COLORS = [
  '#8b5cf6', // violeta (marca)
  '#06b6d4', // cian (marca)
  '#d946ef', // magenta (marca)
  '#22c55e', // verde
  '#f59e0b', // ámbar
  '#3b82f6', // azul
  '#ef4444', // rojo
  '#84cc16', // lime
]
export const OTHER_COLOR = '#94a3b8' // slate para «otros»

/** modelo → color, por ranking global de créditos; el resto cae en «otros». */
export function colorsFor(history: HistoryDay[]): Map<string, string> {
  const ranked = rankModels(history, MODEL_COLORS.length)
  return new Map(ranked.map((m, i) => [m, MODEL_COLORS[i]]))
}

export type StackSeg = { model: string; color: string; credits: number; sharePct: number }
export type StackDay = { date: string; total: number; heightPct: number; segs: StackSeg[] }

/** Columnas apiladas: altura de la columna = total/max; dentro, cada modelo su share. */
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

/** Path SVG de línea + área cerrada para los totales diarios (w×h, eje y invertido). */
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

/** Donut de créditos: circunferencia y dash para el arco consumido. */
export function donut(pct: number, r: number): { circumference: number; dash: number } {
  const circumference = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(100, pct))
  return { circumference, dash: (clamped / 100) * circumference }
}

/** Escapa texto para innerHTML (los ids de modelo vienen de la API). */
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

/** Burn-rate: ritmo medio reciente y proyección al cierre del periodo / agotamiento. */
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

/** CSV del desglose día×modelo para exportar (orca.files.saveAs). */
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