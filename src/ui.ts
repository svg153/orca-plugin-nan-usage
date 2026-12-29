// Lógica del panel HTML (frame aislado de Orca). Habla con el worker vía window.orca.plugin
// y pinta el dashboard con los helpers puros de view.ts. Sin red propia (CSP del frame).
import { fmtNum, percentOf } from './format'
import type { NanUsageSnapshot } from './protocol'
import { areaPaths, colorsFor, donut, esc, stacksFor, OTHER_COLOR, projection, historyCsv } from './view'

type OrcaFrame = {
  plugin: {
    request(name: string, input?: unknown, opts?: { timeoutMs?: number }): Promise<unknown>
    on(event: string, cb: (payload: unknown) => void): { dispose(): void }
  }
  files?: {
    saveAs(opts: { suggestedName: string; mimeType: string; data: ArrayBuffer }): Promise<{ status: string }>
  }
}
const orca = (window as unknown as { orca: OrcaFrame }).orca

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

let snapshot: NanUsageSnapshot | null = null
let keySource: string | null = null
let busy = false
/** Rango de días en la tab Días: 7 | 14 | 0 (= todo el mes disponible). */
let rangeDays = 14
/** Modelo aislado al pulsar su leyenda; null = todos. */
let isolated: string | null = null

const KEY_LABEL: Record<string, string> = {
  secret: 'secret store del plugin (secrets:own)',
  env: 'variable de entorno NAN_API_KEY',
  'providers.json': '~/.copilot/providers.json (BYOK Copilot CLI)',
  none: 'ninguna — guárdala abajo',
}

function setTab(id: string): void {
  for (const t of ['resumen', 'dias', 'modelos', 'clave']) {
    const on = t === id
    $(`tab-${t}`).setAttribute('aria-selected', String(on))
    $(`pan-${t}`).hidden = !on
  }
  try {
    localStorage.setItem('nanusage.tab', id)
  } catch {
    // storage del frame no disponible: la tab no persiste, no es crítico.
  }
}

function renderHeader(): void {
  const dot = $('dot')
  dot.className = 'dot' + (snapshot ? (snapshot.ok ? ' ok' : ' err') : '')
  const banner = $('banner')
  if (snapshot && !snapshot.ok) {
    banner.textContent = snapshot.error ?? 'Error desconocido'
    banner.classList.add('show')
  } else {
    banner.classList.remove('show')
  }
  $('keycallout').hidden = !(keySource === 'none')
  $('refresh').disabled = busy
  $('refresh').textContent = busy ? 'Actualizando…' : 'Actualizar'
}

function renderResumen(): void {
  const s = snapshot
  const pct = percentOf(s)
  $('pct').textContent = pct === null ? '—' : `${pct}%`
  const { circumference, dash } = donut(pct ?? 0, 48)
  $('arc').setAttribute('stroke-dasharray', `${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}`)

  const kv = $('kv')
  if (!s?.credits) {
    kv.innerHTML = '<div class="empty">Cargando…</div>'
  } else {
    const c = s.credits
    kv.innerHTML = `
      <div class="row"><span class="muted">Usados</span><b>${fmtNum(c.used)} cr</b></div>
      <div class="row"><span class="muted">Quedan</span><b>${fmtNum(c.remaining)} cr</b></div>
      <div class="row"><span class="muted">Allowance</span><b>${fmtNum(c.allowance)} cr</b></div>
      <div class="row xs muted"><span>Periodo</span><span>${esc(c.periodStart)} → ${esc(c.periodEnd)}${c.frozen ? ' · CONGELADO' : ''}</span></div>
      ${s.totals ? `<div class="row xs muted"><span>Ventana</span><span>${fmtNum(s.totals.totalTokens)} tok · ${s.totals.apiRequests.toLocaleString('es-ES')} req</span></div>` : ''}
      <div class="row xs muted"><span>Actualizado</span><span>${new Date(s.fetchedAt).toLocaleTimeString()}</span></div>`
  }

  const hist = s?.history ?? []
  const { line, area } = areaPaths(hist.map((h) => h.credits), 300, 56)
  $('area-line').setAttribute('d', line)
  $('area-fill').setAttribute('d', area)
  $('area-range').textContent = hist.length ? `${hist[0].date.slice(5)} → ${hist[hist.length - 1].date.slice(5)}` : ''

  const proj = $('proj')
  if (s?.credits && hist.length > 0) {
    const pr = projection(hist, s.credits)
    const hot = pr.projectedPct !== null && pr.projectedPct >= 100
    const warm = pr.projectedPct !== null && pr.projectedPct >= 85 && !hot
    proj.innerHTML = `
      <div class="cell"><div class="v">${fmtNum(pr.dailyAvg)}</div><div class="k">cr/día (ritmo)</div></div>
      <div class="cell ${hot ? 'hot' : warm ? 'warm' : ''}"><div class="v">${pr.projectedPct === null ? '—' : pr.projectedPct + '%'}</div><div class="k">al cierre (~${fmtNum(pr.projectedEnd)} cr)</div></div>
      <div class="cell"><div class="v">${pr.daysLeft}</div><div class="k">días al cierre</div></div>
      <div class="cell ${pr.exhaustInDays !== null && pr.exhaustInDays <= pr.daysLeft ? 'hot' : ''}"><div class="v">${pr.exhaustInDays === null ? '∞' : pr.exhaustInDays + ' d'}</div><div class="k">hasta agotar</div></div>`
  } else {
    proj.innerHTML = ''
  }
}

/** Historia visible en Días según rango y modelo aislado. */
function visibleHistory(): NanUsageSnapshot['history'] {
  let hist = snapshot?.history ?? []
  if (rangeDays > 0) hist = hist.slice(-rangeDays)
  if (isolated) {
    const top = new Set(colorsFor(snapshot?.history ?? []).keys())
    hist = hist
      .map((d) => {
        if (isolated === 'otros') {
          const rest = (d.parts ?? []).filter((p) => !top.has(p.model)).reduce((a, p) => a + p.credits, 0)
          return { date: d.date, credits: rest, parts: rest > 0 ? [{ model: 'otros', credits: rest }] : [] }
        }
        const p = (d.parts ?? []).find((x) => x.model === isolated)
        return { date: d.date, credits: p ? p.credits : 0, parts: p ? [p] : [] }
      })
      .filter((d) => d.credits > 0)
  }
  return hist
}

function renderDias(): void {
  const hist = visibleHistory()
  const colors = colorsFor(snapshot?.history ?? [])
  const stacks = stacksFor(hist, colors)

  const legend = $('legend')
  const entries = [...colors.entries()]
  legend.innerHTML =
    entries
      .map(([m, c]) => {
        const active = isolated === m
        const dim = isolated !== null && !active
        return `<button class="item${dim ? ' dim' : ''}" data-model="${esc(m)}" aria-pressed="${active}" title="Aislar ${esc(m)}"><span class="swatch" style="background:${c}"></span>${esc(m)}</button>`
      })
      .join('') +
    `<button class="item${isolated !== null && isolated !== 'otros' ? ' dim' : ''}" data-model="otros" aria-pressed="${isolated === 'otros'}" title="Aislar el resto"><span class="swatch" style="background:${OTHER_COLOR}"></span>otros</button>`

  const chart = $('chart')
  chart.innerHTML = stacks
    .map(
      (d) => `<div class="colwrap"><div class="col" style="height:${d.heightPct.toFixed(1)}%" data-date="${esc(d.date)}" data-total="${d.total}">` +
        d.segs
          .map(
            (g) =>
              `<div class="seg" tabindex="0" style="height:${g.sharePct.toFixed(1)}%;background:${g.color}" data-model="${esc(g.model)}" data-credits="${g.credits}" data-date="${esc(d.date)}" aria-label="${esc(g.model)} ${fmtNum(g.credits)} créditos el ${esc(d.date)}"></div>`,
          )
          .join('') +
        '</div></div>',
    )
    .join('')

  $('xlabels').innerHTML = stacks.map((d, i) => `<span>${i % 2 === 0 ? esc(d.date.slice(5)) : ''}</span>`).join('')
}

function renderModelos(): void {
  const s = snapshot
  const colors = colorsFor(s?.history ?? [])
  const rows = s?.byModel ?? []
  const totalCr = rows.reduce((a, m) => a + m.credits, 0) || 1
  $('models').innerHTML = rows
    .slice(0, 14)
    .map((m) => {
      const color = colors.get(m.model) ?? OTHER_COLOR
      const share = (m.credits / totalCr) * 100
      return `<tr>
        <td><div class="mname"><span class="swatch" style="background:${color}"></span><span>${esc(m.model)}</span></div>
            <div class="share"><i style="width:${share.toFixed(1)}%;background:${color}"></i></div></td>
        <td class="num">${fmtNum(m.credits)}</td>
        <td class="num">${fmtNum(m.totalTokens)}</td>
        <td class="num">${m.apiRequests.toLocaleString('es-ES')}</td>
      </tr>`
    })
    .join('') || '<tr><td colspan="4" class="empty">Sin desglose por modelo.</td></tr>'

  const limits = s?.modelLimits ?? []
  const active = limits.filter((l) => l.limitReached || l.limitCredits !== null)
  $('limits').innerHTML =
    limits.length === 0
      ? 'La API no reporta límites por modelo en este snapshot.'
      : active.length === 0
        ? 'Sin límites activos por modelo (nan los trackea).'
        : active
            .map(
              (l) =>
                `<div class="row" style="display:flex;justify-content:space-between;gap:8px;padding:3px 0">
                   <span>${esc(l.model)}</span>
                   <span class="mono">${fmtNum(l.usedCredits)} cr${l.limitCredits !== null ? ` / ${fmtNum(l.limitCredits)}` : ' · sin límite'}${l.limitReached ? ' · LÍMITE' : ''}</span>
                 </div>`,
            )
            .join('')
}

function renderClave(): void {
  $('keysrc').textContent = keySource === null ? '…' : (KEY_LABEL[keySource] ?? keySource)
}

function render(): void {
  renderHeader()
  renderResumen()
  renderDias()
  renderModelos()
  renderClave()
}

async function refresh(): Promise<void> {
  busy = true
  renderHeader()
  try {
    snapshot = (await orca.plugin.request('usage.refresh', {}, { timeoutMs: 30_000 })) as NanUsageSnapshot
  } catch (e) {
    snapshot = { ok: false, error: e instanceof Error ? e.message : String(e), fetchedAt: new Date().toISOString() }
  } finally {
    busy = false
    render()
  }
}

async function saveKey(): Promise<void> {
  const input = $<HTMLInputElement>('keyinput')
  const value = input.value.trim()
  if (!value) return
  const answer = (await orca.plugin.request('key.set', { value }, { timeoutMs: 15_000 })) as {
    ok: boolean
    source: string
    error?: string
  }
  keySource = answer.source
  const err = $('keyerr')
  if (answer.error) {
    err.textContent = answer.error
    err.hidden = false
  } else {
    err.hidden = true
    input.value = ''
  }
  render()
}

/* Tooltip flotante para los segmentos de las columnas. */
const tip = $('tip')
function showTip(seg: HTMLElement, x: number, y: number): void {
  const model = seg.dataset.model ?? ''
  const credits = Number(seg.dataset.credits ?? 0)
  const date = seg.dataset.date ?? ''
  tip.innerHTML = `<div class="t">${esc(date)}</div><div class="r"><span class="swatch" style="background:${seg.style.background}"></span>${esc(model)} · <b>${fmtNum(credits)} cr</b></div>`
  tip.style.display = 'block'
  const pad = 10
  const w = tip.offsetWidth
  const left = Math.min(Math.max(pad, x + 12), window.innerWidth - w - pad)
  tip.style.left = `${left}px`
  tip.style.top = `${Math.max(pad, y - 40)}px`
}
function hideTip(): void {
  tip.style.display = 'none'
}

function wire(): void {
  for (const t of ['resumen', 'dias', 'modelos', 'clave']) {
    $(`tab-${t}`).addEventListener('click', () => setTab(t))
  }
  let saved = 'resumen'
  try {
    saved = localStorage.getItem('nanusage.tab') ?? 'resumen'
  } catch {
    // sin storage: tab por defecto.
  }
  setTab(['resumen', 'dias', 'modelos', 'clave'].includes(saved) ? saved : 'resumen')

  $('refresh').addEventListener('click', () => void refresh())
  $('keysave').addEventListener('click', () => void saveKey())
  $<HTMLInputElement>('keyinput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void saveKey()
  })

  // Rangos de días.
  $('ranges').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-range]') as HTMLElement | null
    if (!btn) return
    rangeDays = Number(btn.dataset.range)
    for (const b of Array.from($('ranges').querySelectorAll('button'))) {
      b.setAttribute('aria-pressed', String(b === btn))
    }
    renderDias()
  })

  // Leyenda: aislar / restaurar modelo.
  $('legend').addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest('button[data-model]') as HTMLElement | null
    if (!item) return
    const m = item.dataset.model ?? ''
    isolated = isolated === m ? null : m
    renderDias()
  })

  // Export CSV del desglose visible (necesita click; solo desktop).
  const exportBtn = $('export')
  if (!orca.files) exportBtn.disabled = true
  exportBtn.addEventListener('click', () => {
    if (!orca.files) return
    const csv = historyCsv(visibleHistory())
    const data = new TextEncoder().encode(csv).buffer as ArrayBuffer
    void orca.files
      .saveAs({ suggestedName: 'nan-usage.csv', mimeType: 'text/csv', data })
      .catch(() => undefined)
  })

  // Tabs navegables con teclado (flechas / Home / End).
  const tablist = document.querySelector('.tabs') as HTMLElement
  const order = ['resumen', 'dias', 'modelos', 'clave']
  tablist.addEventListener('keydown', (e) => {
    const idx = order.findIndex((t) => $(`tab-${t}`) === document.activeElement)
    if (idx < 0) return
    let next = idx
    if (e.key === 'ArrowRight') next = (idx + 1) % order.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + order.length) % order.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = order.length - 1
    else return
    e.preventDefault()
    setTab(order[next])
    $(`tab-${order[next]}`).focus()
  })

  const chart = $('chart')
  chart.addEventListener('mouseover', (e) => {
    const seg = (e.target as HTMLElement).closest('.seg') as HTMLElement | null
    if (seg) showTip(seg, (e as MouseEvent).clientX, (e as MouseEvent).clientY)
  })
  chart.addEventListener('mousemove', (e) => {
    const seg = (e.target as HTMLElement).closest('.seg') as HTMLElement | null
    if (seg) showTip(seg, (e as MouseEvent).clientX, (e as MouseEvent).clientY)
    else hideTip()
  })
  chart.addEventListener('mouseleave', hideTip)
  chart.addEventListener('focusin', (e) => {
    const seg = (e.target as HTMLElement).closest('.seg') as HTMLElement | null
    if (seg) {
      const r = seg.getBoundingClientRect()
      showTip(seg, r.left + r.width / 2, r.top)
    }
  })
  chart.addEventListener('focusout', hideTip)

  orca.plugin.on('usage.changed', (payload) => {
    snapshot = (payload as { snapshot: NanUsageSnapshot }).snapshot
    render()
  })
}

async function init(): Promise<void> {
  wire()
  try {
    snapshot = (await orca.plugin.request('usage.get', {}, { timeoutMs: 30_000 })) as NanUsageSnapshot
  } catch {
    snapshot = null
  }
  try {
    keySource = ((await orca.plugin.request('key.status', {}, { timeoutMs: 10_000 })) as { source: string }).source
  } catch {
    keySource = null
  }
  render()
}

void init()