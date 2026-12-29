// HTML panel logic (Orca isolated frame): dashboard following NaN's official design system
// (KPIs, cache breakdown, credits-by-model, multi-line, model intelligence, cost comparison).
// Talks to the worker via window.orca.plugin; no network of its own (frame CSP).
import { fmtNum, percentOf } from './format'
import type { NanUsageSnapshot, IntelRow, WindowsPayload } from './protocol'
import {
  colorsFor, donut, esc, stacksFor, OTHER_COLOR, projection, historyCsv,
} from './view'
import {
  USE_CASE_LABEL, COST_REFERENCE, estimateBreakdown, estimateUsd, recommendFor,
  type UseCase, type RankedModel,
} from './model-intel'
import { initLang, setLang, getLang, t } from './i18n'

type OrcaFrame = {
  plugin: {
    request(name: string, input?: unknown, opts?: { timeoutMs?: number }): Promise<unknown>
    on(event: string, cb: (payload: unknown) => void): { dispose(): void }
  }
  files?: { saveAs(o: { suggestedName: string; mimeType: string; data: ArrayBuffer }): Promise<{ status: string }> }
}
const orca = (window as unknown as { orca: OrcaFrame }).orca
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

let snapshot: NanUsageSnapshot | null = null
let windows: WindowsPayload | null = null
let intel: IntelRow[] = []
let keySource: string | null = null
let busy = false
let rangeDays = 14
let isolated: string | null = null
let recoCase: UseCase = 'code'
let filterCase: '' | UseCase = ''
let sortBy: 'cost' | 'quality' | 'usage' = 'cost'
let compare: { ok: boolean; prevMonthTokens?: number; prevMonthCredits?: number; prev30dTokens?: number } | null = null
/** Multi-line state for the crosshair. */
let mlSeries: Array<{ date: string; parts: Array<{ model: string; tokens: number }> }> = []
let mlRanked: Array<[string, string]> = []

const TABS = ['resumen', 'dias', 'tendencia', 'modelos', 'coste', 'clave']
const KEY_LABEL: Record<string, string> = {
  secret: 'plugin secret store (secrets:own)',
  env: 'NAN_API_KEY environment variable',
  'providers.json': '~/.copilot/providers.json (Copilot CLI BYOK)',
  none: 'none — save it below',
}
const fmtTok = (n: number): string => {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return String(n)
}
const usd = (n: number): string => `$${n.toLocaleString('es-ES', { maximumFractionDigits: 0 })}`
/** Badge de delta porcentual vs un periodo previo (verde si baja el gasto, rojo si sube). */
function deltaBadge(cur: number | undefined, prev: number | undefined): string {
  if (cur === undefined || prev === undefined || prev <= 0) return ''
  const d = Math.round(((cur - prev) / prev) * 100)
  const color = d <= 0 ? 'var(--ok)' : 'var(--danger)'
  return ` <span class="u" style="color:${color}">${d >= 0 ? '+' : ''}${d}%</span>`
}

function setTab(id: string): void {
  for (const t of TABS) {
    const on = t === id
    $(`tab-${t}`).setAttribute('aria-selected', String(on))
    $(`pan-${t}`).hidden = !on
  }
  try { localStorage.setItem('nanusage.tab', id) } catch { /* sin storage */ }
}

function renderHeader(): void {
  $('dot').className = 'dot' + (snapshot ? (snapshot.ok ? ' ok' : ' err') : '')
  const b = $('banner')
  if (snapshot && !snapshot.ok) { b.textContent = snapshot.error ?? 'Error desconocido'; b.classList.add('show') }
  else b.classList.remove('show')
  $('keycallout').hidden = keySource !== 'none'
  const refreshBtn = $<HTMLButtonElement>('refresh')
  refreshBtn.disabled = busy
  refreshBtn.textContent = busy ? t('refreshing') : t('refresh')
}

function renderResumen(): void {
  const s = snapshot
  $('kpi-total').innerHTML = `${fmtTok(s?.allTimeTokens ?? 0)} <span class="u">tokens</span>`
  $('kpi-30d').innerHTML = `${fmtTok(windows?.d30?.totalTokens ?? 0)} <span class="u">tokens</span>${deltaBadge(windows?.d30?.totalTokens, compare?.prev30dTokens)}`
  $('kpi-24h').innerHTML = `${fmtTok(windows?.h24?.totalTokens ?? 0)} <span class="u">tokens</span>`

  const rows = s?.byModel ?? []
  const bd = estimateBreakdown(rows)
  const hit = bd.cacheHitRate === null ? null : Math.round(bd.cacheHitRate * 100)
  $('bd-range').textContent = s?.credits ? `${s.credits.periodStart} → ${s.credits.periodEnd}` : ''
  $('breakdown').innerHTML = `
    <div class="cell"><div class="k">Cache hit rate</div><div class="v">${hit === null ? '—' : hit + '%'}</div><div class="s">input from cache</div></div>
    <div class="cell"><div class="k"><span class="swatch" style="background:#8b5cf6"></span>New input</div><div class="v">${fmtNum(bd.newInputCr)}</div><div class="s">credits (est.)</div></div>
    <div class="cell"><div class="k"><span class="swatch" style="background:#06b6d4"></span>From cache</div><div class="v">${fmtNum(bd.cacheCr)}</div><div class="s">credits (est.)</div></div>
    <div class="cell"><div class="k"><span class="swatch" style="background:#f59e0b"></span>Responses</div><div class="v">${fmtNum(bd.responseCr)}</div><div class="s">credits (est.)</div></div>`
  const tot = bd.newInputCr + bd.cacheCr + bd.responseCr || 1
  $('bd-bar').innerHTML = `
    <i style="width:${(bd.newInputCr / tot) * 100}%;background:#8b5cf6"></i>
    <i style="width:${(bd.cacheCr / tot) * 100}%;background:#06b6d4"></i>
    <i style="width:${(bd.responseCr / tot) * 100}%;background:#f59e0b"></i>`

  const pct = percentOf(s)
  $('pct').textContent = pct === null ? '—' : `${pct}%`
  const { circumference, dash } = donut(pct ?? 0, 50)
  $('arc').setAttribute('stroke-dasharray', `${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}`)
  const colors = colorsFor(s?.history ?? [])
  $('cr-models').innerHTML = rows.slice(0, 6).map((m) => {
    const intelRow = intel.find((i) => i.id === m.model)
    const badges =
      (intelRow?.free ? '<span class="badge free">FREE</span>' : '') +
      (intelRow?.zdr ? '<span class="badge zdr">ZDR</span>' : '') +
      (intelRow?.ext ? '<span class="badge ext">EXT</span>' : '')
    return `<div class="mrow"><div class="nm"><span class="swatch" style="background:${colors.get(m.model) ?? OTHER_COLOR}"></span><span class="t">${esc(m.model)}</span>${badges}</div><span class="val">${fmtNum(m.credits)} cr</span></div>`
  }).join('') || '<div class="empty">No per-model data.</div>'
  if (s?.credits) {
    const pr = projection(s.history ?? [], s.credits)
    $('cr-renew').textContent = `renews in ${pr.daysLeft} d`
    $('cr-foot').textContent = `${fmtNum(s.credits.used)} / ${fmtNum(s.credits.allowance)} cr used · left ${fmtNum(s.credits.remaining)} · periodo ${s.credits.periodStart} → ${s.credits.periodEnd}${s.credits.frozen ? ' · FROZEN' : ''}`
    const curTok = s.totals?.totalTokens ?? 0
    const prevTok = compare?.prevMonthTokens
    if (prevTok && prevTok > 0) {
      const d = Math.round(((curTok - prevTok) / prevTok) * 100)
      $('cr-foot').textContent += ` · ${t('vs.prev')}: ${d >= 0 ? '+' : ''}${d}% tokens`
    }
  }
  const hist = s?.history ?? []
  const proj = $('proj')
  if (s?.credits && hist.length > 0) {
    const pr = projection(hist, s.credits)
    const hot = pr.projectedPct !== null && pr.projectedPct >= 100
    const warm = pr.projectedPct !== null && pr.projectedPct >= 85 && !hot
    proj.innerHTML = `
      <div class="cell"><div class="v">${fmtNum(pr.dailyAvg)}</div><div class="k">cr/day</div></div>
      <div class="cell ${hot ? 'hot' : warm ? 'warm' : ''}"><div class="v">${pr.projectedPct === null ? '—' : pr.projectedPct + '%'}</div><div class="k">at close</div></div>
      <div class="cell"><div class="v">${pr.daysLeft}</div><div class="k">days to close</div></div>
      <div class="cell ${pr.exhaustInDays !== null && pr.exhaustInDays <= pr.daysLeft ? 'hot' : ''}"><div class="v">${pr.exhaustInDays === null ? '∞' : pr.exhaustInDays + ' d'}</div><div class="k">until exhausted</div></div>`
  } else proj.innerHTML = '<div class="empty">No history to project.</div>'
}

function visibleHistory(): NonNullable<NanUsageSnapshot['history']> {
  let hist = snapshot?.history ?? []
  if (rangeDays > 0) hist = hist.slice(-rangeDays)
  if (isolated) {
    const top = new Set(colorsFor(snapshot?.history ?? []).keys())
    hist = hist.map((d) => {
      if (isolated === 'other') {
        const rest = (d.parts ?? []).filter((p) => !top.has(p.model)).reduce((a, p) => a + p.credits, 0)
        return { date: d.date, credits: rest, parts: rest > 0 ? [{ model: 'other', credits: rest }] : [] }
      }
      const p = (d.parts ?? []).find((x) => x.model === isolated)
      return { date: d.date, credits: p ? p.credits : 0, parts: p ? [p] : [] }
    }).filter((d) => d.credits > 0)
  }
  return hist
}

function renderDias(): void {
  const hist = visibleHistory()
  const colors = colorsFor(snapshot?.history ?? [])
  const stacks = stacksFor(hist, colors)
  $('legend').innerHTML =
    [...colors.entries()].map(([m, c]) => {
      const active = isolated === m
      const dim = isolated !== null && !active
      return `<button class="item${dim ? ' dim' : ''}" data-model="${esc(m)}" aria-pressed="${active}"><span class="swatch" style="background:${c}"></span>${esc(m)}</button>`
    }).join('') +
    `<button class="item${isolated !== null && isolated !== 'other' ? ' dim' : ''}" data-model="other" aria-pressed="${isolated === 'other'}"><span class="swatch" style="background:${OTHER_COLOR}"></span>other</button>`
  $('chart').innerHTML = stacks.map((d) =>
    `<div class="colwrap"><div class="col" style="height:${d.heightPct.toFixed(1)}%">` +
    d.segs.map((g) => `<div class="seg" tabindex="0" style="height:${g.sharePct.toFixed(1)}%;background:${g.color}" data-model="${esc(g.model)}" data-credits="${g.credits}" data-date="${esc(d.date)}" aria-label="${esc(g.model)} ${fmtNum(g.credits)} cr ${esc(d.date)}"></div>`).join('') +
    '</div></div>').join('')
  $('xlabels').innerHTML = stacks.map((d, i) => `<span>${i % 2 === 0 ? esc(d.date.slice(5)) : ''}</span>`).join('')
}

function renderTendencia(): void {
  const series = windows?.series ?? []
  const totals = new Map<string, number>()
  for (const d of series) for (const p of d.parts) totals.set(p.model, (totals.get(p.model) ?? 0) + p.tokens)
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  const colorOf = new Map(ranked.map(([m], i) => [m, ['#8b5cf6', '#06b6d4', '#d946ef', '#22c55e', '#f59e0b', '#3b82f6', '#ef4444', '#84cc16'][i]]))
  mlSeries = series
  mlRanked = ranked.map(([m]) => [m, colorOf.get(m) as string])
  $('ml-legend').innerHTML = ranked.map(([m]) => `<span class="item" style="cursor:default"><span class="swatch" style="background:${colorOf.get(m)}"></span>${esc(m)}</span>`).join('')
  const max = Math.max(...series.map((d) => Math.max(...d.parts.map((p) => p.tokens), 0)), 1)
  const W = 300, H = 150
  const x = (i: number) => (series.length > 1 ? (i / (series.length - 1)) * W : W / 2)
  const y = (v: number) => H - (v / max) * (H - 6) - 3
  let svg = ''
  for (const [m] of ranked) {
    const pts = series.map((d, i) => {
      const p = d.parts.find((q) => q.model === m)
      return `${x(i).toFixed(1)},${y(p ? p.tokens : 0).toFixed(1)}`
    })
    svg += `<polyline fill="none" stroke="${colorOf.get(m)}" stroke-width="1.4" points="${pts.join(' ')}"/>`
  }
  $('ml').innerHTML = svg + '<line id="ml-cross" x1="0" x2="0" y1="0" y2="150" stroke="var(--muted)" stroke-width="0.6" stroke-dasharray="3 3" visibility="hidden"/>'
  $('ml-x').innerHTML = series.map((d, i) => `<span>${i % 5 === 0 ? esc(d.date.slice(5)) : ''}</span>`).join('')
}

function asRanked(r: IntelRow): RankedModel {
  return { ...r, useCases: r.useCases as UseCase[], tier: r.tier as 1 | 2 | 3 | 4 }
}

function renderModelos(): void {
  const rows = intel.map(asRanked)
  const picks = recommendFor(recoCase, rows).slice(0, 3)
  $('reco').innerHTML = picks.map((p, i) =>
    `<div class="pick"><span class="rank">#${i + 1}</span><div style="flex:1"><b>${esc(p.name)}</b> ${p.free ? '<span class="badge free">FREE</span>' : ''}<div class="why">${esc(p.blurb)} · ${p.effectiveCr !== null ? fmtNum(p.effectiveCr) + ' cr/1M observed' : p.blendCr !== null ? fmtNum(p.blendCr) + ' cr/1M blend' : 'rates n/a'} · tier ${p.tier}</div></div><button data-launch="${esc(p.id)}" title="Launch an agent pre-configured with this model">${esc(t('launch'))}</button></div>`
  ).join('') || '<div class="empty">No models for that case.</div>'

  let list = rows
  const fc = filterCase
  if (fc) list = list.filter((r) => r.useCases.includes(fc))
  list = [...list].sort((a, b) => {
    if (sortBy === 'usage') return b.usedCredits - a.usedCredits
    if (sortBy === 'quality') return a.tier - b.tier || (a.effectiveCr ?? 1e9) - (b.effectiveCr ?? 1e9)
    const ca = a.free ? -1 : (a.effectiveCr ?? a.blendCr ?? 1e9)
    const cb = b.free ? -1 : (b.effectiveCr ?? b.blendCr ?? 1e9)
    return ca - cb
  })
  $('intel').innerHTML = list.map((r) => {
    const badges = (r.free ? '<span class="badge free">FREE</span>' : '') + (r.zdr ? '<span class="badge zdr">ZDR</span>' : '') + (r.ext ? '<span class="badge ext">EXT</span>' : '')
    const cost = r.free ? '0' : r.effectiveCr !== null ? fmtNum(r.effectiveCr) : r.blendCr !== null ? `~${fmtNum(r.blendCr)}` : 'n/d'
    return `<tr>
      <td><div class="mrow" style="border:none;padding:0"><div class="nm"><span class="t">${esc(r.name)}</span>${badges}</div></div>
          <div class="chips">${r.useCases.map((u) => `<span class="chip">${esc(USE_CASE_LABEL[u as UseCase] ?? u)}</span>`).join('')}</div></td>
      <td class="xs muted">${r.vision ? '👁' : ''}${r.reasoning ? '🧠' : ''}${r.tools ? '🔧' : ''}</td>
      <td class="num">${cost}</td>
      <td class="num">${fmtNum(r.usedCredits)}</td>
      <td class="num">${r.contextWindow ? fmtTok(r.contextWindow) : '—'}</td>
    </tr>`
  }).join('') || '<tr><td colspan="5" class="empty">No models.</td></tr>'
}

function renderCoste(): void {
  const monthPrompt = (snapshot?.byModel ?? []).reduce((a, m) => a + m.promptTokens, 0)
  const monthComp = (snapshot?.byModel ?? []).reduce((a, m) => a + m.completionTokens, 0)
  const w = windows
  $('cost').innerHTML = COST_REFERENCE.map((c) => {
    const h24 = w?.h24 ? estimateUsd(w.h24.promptTokens, w.h24.completionTokens, c.inputUsd, c.outputUsd) : 0
    const d30 = w?.d30 ? estimateUsd(w.d30.promptTokens, w.d30.completionTokens, c.inputUsd, c.outputUsd) : 0
    const mes = estimateUsd(monthPrompt, monthComp, c.inputUsd, c.outputUsd)
    return `<tr><td>${esc(c.model)} <span class="xs muted">${esc(c.provider)}</span></td><td class="num">${usd(h24)}</td><td class="num">${usd(d30)}</td><td class="num"><b>${usd(mes)}</b></td></tr>`
  }).join('')
}

function renderClave(): void {
  $('keysrc').textContent = keySource === null ? '…' : (KEY_LABEL[keySource] ?? keySource)
}

function render(): void {
  renderHeader(); renderResumen(); renderDias(); renderTendencia(); renderModelos(); renderCoste(); renderClave()
}

async function refresh(): Promise<void> {
  busy = true; renderHeader()
  try {
    snapshot = (await orca.plugin.request('usage.refresh', {}, { timeoutMs: 30_000 })) as NanUsageSnapshot
    windows = (await orca.plugin.request('usage.windows', {}, { timeoutMs: 60_000 })) as WindowsPayload
    intel = ((await orca.plugin.request('models.intel', {}, { timeoutMs: 30_000 })) as { rows: IntelRow[] }).rows
    compare = (await orca.plugin.request('usage.compare', {}, { timeoutMs: 60_000 })) as typeof compare
  } catch (e) {
    snapshot = { ok: false, error: e instanceof Error ? e.message : String(e), fetchedAt: new Date().toISOString() }
  } finally { busy = false; render() }
}

async function saveKey(): Promise<void> {
  const input = $<HTMLInputElement>('keyinput')
  const value = input.value.trim()
  if (!value) return
  const a = (await orca.plugin.request('key.set', { value }, { timeoutMs: 15_000 })) as { ok: boolean; source: string; error?: string }
  keySource = a.source
  const err = $('keyerr')
  if (a.error) { err.textContent = a.error; err.hidden = false } else { err.hidden = true; input.value = '' }
  render()
}

const tip = $('tip')
function showTip(seg: HTMLElement, x: number, y: number): void {
  tip.innerHTML = `<div class="t">${esc(seg.dataset.date ?? '')}</div><div class="r"><span class="swatch" style="background:${seg.style.background}"></span>${esc(seg.dataset.model ?? '')} · <b>${fmtNum(Number(seg.dataset.credits ?? 0))} cr</b></div>`
  tip.style.display = 'block'
  const left = Math.min(Math.max(10, x + 12), window.innerWidth - tip.offsetWidth - 10)
  tip.style.left = `${left}px`; tip.style.top = `${Math.max(10, y - 40)}px`
}
const hideTip = (): void => { tip.style.display = 'none' }

function wire(): void {
  initLang()
  $<HTMLSelectElement>('lang').value = getLang()
  $<HTMLSelectElement>('lang').addEventListener('change', (e) => { setLang((e.target as HTMLSelectElement).value as 'es' | 'en'); render() })
  for (const t of TABS) $(`tab-${t}`).addEventListener('click', () => setTab(t))
  let saved = 'resumen'
  try { saved = localStorage.getItem('nanusage.tab') ?? 'resumen' } catch { /* noop */ }
  setTab(TABS.includes(saved) ? saved : 'resumen')

  $('refresh').addEventListener('click', () => void refresh())
  $('keysave').addEventListener('click', () => void saveKey())
  $<HTMLInputElement>('keyinput').addEventListener('keydown', (e) => { if (e.key === 'Enter') void saveKey() })

  $('ranges').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-range]') as HTMLElement | null
    if (!btn) return
    rangeDays = Number(btn.dataset.range)
    for (const b of Array.from($('ranges').querySelectorAll('button'))) b.setAttribute('aria-pressed', String(b === btn))
    renderDias()
  })
  $('legend').addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest('button[data-model]') as HTMLElement | null
    if (!item) return
    const m = item.dataset.model ?? ''
    isolated = isolated === m ? null : m
    renderDias()
  })
  const exportBtn = $<HTMLButtonElement>('export')
  if (!orca.files) exportBtn.disabled = true
  exportBtn.addEventListener('click', () => {
    if (!orca.files) return
    const data = new TextEncoder().encode(historyCsv(visibleHistory())).buffer as ArrayBuffer
    void orca.files.saveAs({ suggestedName: 'nan-usage.csv', mimeType: 'text/csv', data }).catch(() => undefined)
  })

  const caseOpts = Object.entries(USE_CASE_LABEL).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')
  $<HTMLSelectElement>('reco-case').innerHTML = caseOpts
  $<HTMLSelectElement>('reco-case').value = recoCase
  $<HTMLSelectElement>('reco-case').addEventListener('change', (e) => { recoCase = (e.target as HTMLSelectElement).value as UseCase; renderModelos() })
  $<HTMLSelectElement>('filter-case').innerHTML = `<option value="">All cases</option>` + caseOpts
  $<HTMLSelectElement>('filter-case').addEventListener('change', (e) => { filterCase = (e.target as HTMLSelectElement).value as '' | UseCase; renderModelos() })
  $<HTMLSelectElement>('sort-by').addEventListener('change', (e) => { sortBy = (e.target as HTMLSelectElement).value as 'cost' | 'quality' | 'usage'; renderModelos() })

  // Launch a subagent with the recommended model (agent.launch + agent.launch.before hook).
  $('reco').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-launch]') as HTMLElement | null
    if (!btn) return
    const model = btn.dataset.launch ?? ''
    const agent = $<HTMLSelectElement>('launch-agent').value
    const status = $('launch-status')
    status.textContent = `Launching ${agent} with ${model}…`
    void orca.plugin
      .request('agent.launchWithModel', { agent, model }, { timeoutMs: 30_000 })
      .then((r) => {
        const res = r as { ok: boolean; terminalId?: string; error?: string }
        status.textContent = res.ok ? `Agent ${agent} launched with ${model} (terminal ${res.terminalId}).` : `Could not launch: ${res.error ?? 'error'}`
      })
      .catch((err) => { status.textContent = `Could not launch: ${err instanceof Error ? err.message : String(err)}` })
  })

  const tablist = document.querySelector('.tabs') as HTMLElement
  tablist.addEventListener('keydown', (e) => {
    const idx = TABS.findIndex((t) => $(`tab-${t}`) === document.activeElement)
    if (idx < 0) return
    let next = idx
    if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = TABS.length - 1
    else return
    e.preventDefault(); setTab(TABS[next]); $(`tab-${TABS[next]}`).focus()
  })

  const chart = $('chart')
  chart.addEventListener('mouseover', (e) => { const s = (e.target as HTMLElement).closest('.seg') as HTMLElement | null; if (s) showTip(s, (e as MouseEvent).clientX, (e as MouseEvent).clientY) })
  chart.addEventListener('mousemove', (e) => { const s = (e.target as HTMLElement).closest('.seg') as HTMLElement | null; if (s) showTip(s, (e as MouseEvent).clientX, (e as MouseEvent).clientY); else hideTip() })
  chart.addEventListener('mouseleave', hideTip)
  chart.addEventListener('focusin', (e) => { const s = (e.target as HTMLElement).closest('.seg') as HTMLElement | null; if (s) { const r = s.getBoundingClientRect(); showTip(s, r.left + r.width / 2, r.top) } })
  chart.addEventListener('focusout', hideTip)

  // Crosshair over the multi-line: vertical line + tooltip with the day's values.
  const ml = $('ml')
  ml.addEventListener('mousemove', (e) => {
    if (mlSeries.length === 0) return
    const r = ml.getBoundingClientRect()
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
    const idx = Math.round(frac * (mlSeries.length - 1))
    const day = mlSeries[idx]
    const cross = document.getElementById('ml-cross')
    if (cross) { const x = (mlSeries.length > 1 ? (idx / (mlSeries.length - 1)) * 300 : 150); cross.setAttribute('x1', String(x)); cross.setAttribute('x2', String(x)); cross.setAttribute('visibility', 'visible') }
    const rows = mlRanked.map(([m, c]) => {
      const p = day.parts.find((q) => q.model === m)
      return `<div class="r"><span class="swatch" style="background:${c}"></span>${esc(m)} · <b>${fmtTok(p ? p.tokens : 0)}</b></div>`
    }).join('')
    tip.innerHTML = `<div class="t">${esc(day.date)}</div>${rows}`
    tip.style.display = 'block'
    tip.style.left = `${Math.min(Math.max(10, e.clientX + 12), window.innerWidth - tip.offsetWidth - 10)}px`
    tip.style.top = `${Math.max(10, e.clientY - 60)}px`
  })
  ml.addEventListener('mouseleave', () => { hideTip(); const c = document.getElementById('ml-cross'); if (c) c.setAttribute('visibility', 'hidden') })

  orca.plugin.on('usage.changed', (p) => { snapshot = (p as { snapshot: NanUsageSnapshot }).snapshot; render() })
}

async function init(): Promise<void> {
  wire()
  try { snapshot = (await orca.plugin.request('usage.get', {}, { timeoutMs: 30_000 })) as NanUsageSnapshot } catch { snapshot = null }
  try { keySource = ((await orca.plugin.request('key.status', {}, { timeoutMs: 10_000 })) as { source: string }).source } catch { keySource = null }
  try { windows = (await orca.plugin.request('usage.windows', {}, { timeoutMs: 60_000 })) as WindowsPayload } catch { windows = null }
  try { intel = ((await orca.plugin.request('models.intel', {}, { timeoutMs: 30_000 })) as { rows: IntelRow[] }).rows } catch { intel = [] }
  try { compare = (await orca.plugin.request('usage.compare', {}, { timeoutMs: 60_000 })) as typeof compare } catch { compare = null }
  render()
}
void init()