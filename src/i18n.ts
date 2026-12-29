// Lightweight panel i18n. English is the source language (international repo); Spanish is a
// translation. Covers static nodes marked data-i18n plus the main dynamic strings via t().
// Default follows orca.locale; the user can force it with the header selector (persisted).
export type Lang = 'en' | 'es'

const DICT: Record<string, { en: string; es: string }> = {
  'tab.resumen': { en: 'Overview', es: 'Resumen' },
  'tab.dias': { en: 'Days', es: 'Días' },
  'tab.tendencia': { en: 'Trend', es: 'Tendencia' },
  'tab.modelos': { en: 'Models', es: 'Modelos' },
  'tab.coste': { en: 'Cost', es: 'Coste' },
  'tab.clave': { en: 'Key', es: 'Clave' },
  'refresh': { en: 'Refresh', es: 'Actualizar' },
  'refreshing': { en: 'Refreshing…', es: 'Actualizando…' },
  'kpi.total': { en: 'Total', es: 'Total' },
  'kpi.30d': { en: '30 days', es: '30 días' },
  'kpi.24h': { en: '24 hours', es: '24 horas' },
  'bd.title': { en: 'Usage breakdown', es: 'Desglose de uso' },
  'cr.title': { en: 'Period credits', es: 'Créditos del periodo' },
  'proj.title': { en: 'Projection', es: 'Proyección' },
  'ml.title': { en: 'Model usage (tokens/day)', es: 'Uso por modelo (tokens/día)' },
  'reco.title': { en: 'Recommender', es: 'Recomendador' },
  'cat.title': { en: 'Smart catalog', es: 'Catálogo inteligente' },
  'cost.title': { en: 'Cost comparison', es: 'Comparativa de coste' },
  'key.title': { en: 'API key', es: 'API key' },
  'export': { en: 'Export CSV', es: 'Exportar CSV' },
  'launch': { en: 'Launch', es: 'Lanzar' },
  'savekey': { en: 'Save key', es: 'Guardar clave' },
  'reco.case': { en: 'For which case?', es: '¿Para qué caso?' },
  'reco.with': { en: 'Launch with', es: 'Lanzar con' },
  'empty': { en: 'No data.', es: 'Sin datos.' },
  'vs.prev': { en: 'vs last month', es: 'vs mes anterior' },
}

let lang: Lang = 'en'

export function setLang(l: Lang): void {
  lang = l
  try { localStorage.setItem('nanusage.lang', l) } catch { /* no storage */ }
  for (const el of Array.from(document.querySelectorAll('[data-i18n]'))) {
    const key = el.getAttribute('data-i18n') ?? ''
    const entry = DICT[key]
    if (entry) el.textContent = entry[lang]
  }
}

export function getLang(): Lang {
  return lang
}

export function initLang(): Lang {
  let saved: string | null = null
  try { saved = localStorage.getItem('nanusage.lang') } catch { /* noop */ }
  if (saved === 'es' || saved === 'en') lang = saved
  else {
    const locale = (window as unknown as { orca?: { locale?: string } }).orca?.locale ?? ''
    lang = locale.toLowerCase().startsWith('es') ? 'es' : 'en'
  }
  return lang
}

export function t(key: string): string {
  return DICT[key]?.[lang] ?? key
}