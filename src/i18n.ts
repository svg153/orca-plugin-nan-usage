// i18n ligero del panel (ES/EN). Cubre tabs, títulos de sección, botones y KPIs (nodos estáticos
// con data-i18n) y las cadenas dinámicas principales vía t(). El idioma por defecto sigue
// orca.locale si está disponible; el usuario puede forzarlo con el selector de la cabecera.
export type Lang = 'es' | 'en'

const DICT: Record<string, { es: string; en: string }> = {
  'tab.resumen': { es: 'Resumen', en: 'Overview' },
  'tab.dias': { es: 'Días', en: 'Days' },
  'tab.tendencia': { es: 'Tendencia', en: 'Trend' },
  'tab.modelos': { es: 'Modelos', en: 'Models' },
  'tab.coste': { es: 'Coste', en: 'Cost' },
  'tab.clave': { es: 'Clave', en: 'Key' },
  'refresh': { es: 'Actualizar', en: 'Refresh' },
  'refreshing': { es: 'Actualizando…', en: 'Refreshing…' },
  'kpi.total': { es: 'Total', en: 'Total' },
  'kpi.30d': { es: '30 días', en: '30 days' },
  'kpi.24h': { es: '24 horas', en: '24 hours' },
  'bd.title': { es: 'Usage breakdown', en: 'Usage breakdown' },
  'cr.title': { es: 'Créditos del periodo', en: 'Period credits' },
  'proj.title': { es: 'Proyección', en: 'Projection' },
  'ml.title': { es: 'Model usage (tokens/día)', en: 'Model usage (tokens/day)' },
  'reco.title': { es: 'Recomendador', en: 'Recommender' },
  'cat.title': { es: 'Catálogo inteligente', en: 'Smart catalog' },
  'cost.title': { es: 'Cost comparison', en: 'Cost comparison' },
  'key.title': { es: 'API key', en: 'API key' },
  'export': { es: 'Exportar CSV', en: 'Export CSV' },
  'launch': { es: 'Lanzar', en: 'Launch' },
  'savekey': { es: 'Guardar clave', en: 'Save key' },
  'reco.case': { es: '¿Para qué caso?', en: 'For which case?' },
  'reco.with': { es: 'Lanzar con', en: 'Launch with' },
  'empty': { es: 'Sin datos.', en: 'No data.' },
  'vs.prev': { es: 'vs mes anterior', en: 'vs last month' },
}

let lang: Lang = 'es'

export function setLang(l: Lang): void {
  lang = l
  try { localStorage.setItem('nanusage.lang', l) } catch { /* sin storage */ }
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
    lang = locale.toLowerCase().startsWith('en') ? 'en' : 'es'
  }
  return lang
}

export function t(key: string): string {
  return DICT[key]?.[lang] ?? key
}