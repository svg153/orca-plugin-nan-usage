// Helpers puros compartidos por el worker y el panel (sin dependencias de Node ni de Orca:
// el panel vive en un frame sandboxed donde no existen los módulos `node:*`).
import type { NanUsageSnapshot } from './protocol'

/** Formatea números grandes al estilo del script nan-usage (B/M/k). */
export function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '?'
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

/** % de créditos consumidos del periodo; null sin datos de créditos. */
export function percentOf(s: NanUsageSnapshot | null): number | null {
  if (!s || !s.credits || s.credits.allowance <= 0) return null
  return Math.round((s.credits.used / s.credits.allowance) * 100)
}

/** Color según el % consumido: <70 success, 70-90 warning, >90 danger. */
export function toneFor(p: number | null): 'neutral' | 'success' | 'warning' | 'danger' {
  if (p === null) return 'neutral'
  if (p >= 90) return 'danger'
  if (p >= 70) return 'warning'
  return 'success'
}

/** Texto del item de la barra de estado (≤64 caracteres). */
export function statusText(s: NanUsageSnapshot): string {
  if (s.missingKey) return 'NaN: falta API key'
  if (!s.ok || !s.credits) return 'NaN —'
  const { used, allowance } = s.credits
  const pct = allowance > 0 ? Math.round((used / allowance) * 100) : 0
  return `NaN ${fmtNum(used)}/${fmtNum(allowance)} cr · ${pct}%`.slice(0, 64)
}

/** Color del item de la barra de estado. */
export function statusTone(s: NanUsageSnapshot): 'neutral' | 'success' | 'warning' | 'danger' {
  if (s.missingKey) return 'warning'
  return toneFor(percentOf(s))
}

/** Tooltip del item (≤256 caracteres): periodo, usados, restantes y top de modelos. */
export function statusTooltip(s: NanUsageSnapshot): string {
  if (s.missingKey)
    return 'Falta la API key de NaN: abre el panel NaN Usage (Settings → Plugins → NaN Usage) y guárdala en el secret store.'.slice(
      0,
      256,
    )
  if (!s.ok) return `NaN Builders: ${s.error ?? 'error'}`.slice(0, 256)
  const c = s.credits
  if (!c) return 'NaN Builders: sin datos de créditos en la respuesta'.slice(0, 256)
  const base = `NaN Builders ${c.periodStart} → ${c.periodEnd}: ${fmtNum(c.used)}/${fmtNum(c.allowance)} cr usados, quedan ${fmtNum(c.remaining)}`
  const top = (s.byModel ?? [])
    .slice(0, 3)
    .map((m) => `${m.model} ${fmtNum(m.credits)}cr`)
    .join(' · ')
  return (top ? `${base}. Top: ${top}` : base).slice(0, 256)
}

/** Estado de alertas persistido entre refreshes; se rearma al bajar del umbral. */
export type AlertState = { warned: boolean; critical: boolean }

/** Decide qué alertas disparan al pasar de `prev` a `pct` y el nuevo estado.
 *  `pct` null (sin créditos) no dispara ni cambia nada; critical implica warn. */
export function crossingAlerts(
  pct: number | null,
  prev: AlertState,
  warnPercent: number,
  criticalPercent: number,
): { next: AlertState; fired: Array<'warn' | 'critical'> } {
  if (pct === null) return { next: prev, fired: [] }
  const fired: Array<'warn' | 'critical'> = []
  const next: AlertState = { ...prev }
  if (pct >= criticalPercent) {
    if (!prev.critical) fired.push('critical')
    next.critical = true
    next.warned = true
  } else if (pct >= warnPercent) {
    if (!prev.warned) fired.push('warn')
    next.warned = true
    next.critical = false
  } else {
    next.warned = false
    next.critical = false
  }
  return { next, fired }
}