#!/usr/bin/env node
// NaN Usage MCP server (stdio, zero dependencies).
// Exposes two tools to any MCP client Orca launches with this plugin enabled:
//   nan_credits    — credit snapshot for the current period
//   nan_recommend  — top models for a use case (curated intel)
// The API key is NEVER in the manifest: it is read at runtime from NAN_API_KEY
// or Copilot CLI's providers.json (same resolution order as the plugin worker).
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { MODEL_INTEL, USE_CASES, recommendFor } from './intel.mjs'

const DEFAULT_BASE = 'https://api.nan.builders/v1'

export function resolveKey(env = process.env, home = homedir()) {
  if (env.NAN_API_KEY) return env.NAN_API_KEY
  try {
    const raw = readFileSync(join(home, '.copilot', 'providers.json'), 'utf8')
    const parsed = JSON.parse(raw)
    const providers = Array.isArray(parsed.providers) ? parsed.providers : []
    const nan = providers.find((p) => p.id === 'nan' || p.name === 'nan')
    return nan?.apiKey ?? nan?.key ?? null
  } catch {
    return null
  }
}

export async function creditsSnapshot(key, baseUrl = DEFAULT_BASE) {
  if (!key) return { ok: false, error: 'no API key (set NAN_API_KEY or Copilot providers.json)' }
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const iso = (d) => d.toISOString().slice(0, 10)
  const res = await fetch(`${baseUrl}/usage?start_date=${iso(start)}&end_date=${iso(now)}`, {
    headers: { Authorization: `Bearer ${key}` },
  })
  if (!res.ok) return { ok: false, error: `usage HTTP ${res.status}` }
  const data = await res.json()
  const credits = data.credits ?? {}
  const byModel = new Map()
  for (const row of data.data ?? []) {
    const entry = byModel.get(row.model) ?? { model: row.model, credits: 0, tokens: 0 }
    entry.credits += row.credits ?? 0
    entry.tokens += row.total_tokens ?? 0
    byModel.set(row.model, entry)
  }
  const top = [...byModel.values()].sort((a, b) => b.credits - a.credits).slice(0, 5)
  return {
    ok: true,
    period: { start: credits.period_start ?? iso(start), end: credits.period_end ?? iso(now) },
    allowance: credits.allowance ?? null,
    used: credits.used ?? null,
    remaining: credits.remaining ?? null,
    frozen: Boolean(credits.frozen),
    topModels: top,
  }
}

export function recommend(useCase, limit = 3) {
  const rows = MODEL_INTEL.map((m) => ({
    ...m,
    effectiveCr: null,
    blendCr: null,
    usedCredits: 0,
    totalTokens: 0,
  }))
  const picks = useCase ? recommendFor(useCase, rows) : rows
  return picks.slice(0, limit).map((p) => ({ id: p.id, name: p.name, tier: p.tier, free: p.free, useCases: p.useCases, blurb: p.blurb }))
}

// ---- minimal stdio JSON-RPC ----
const TOOLS = [
  {
    name: 'nan_credits',
    description: 'NaN Builders credit snapshot for the current period (allowance, used, remaining, top models).',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'nan_recommend',
    description: 'Top NaN models for a use case (code, agents, planner, reasoning, cheap, vision, docs, everyday).',
    inputSchema: {
      type: 'object',
      properties: {
        case: { type: 'string', enum: USE_CASES, description: 'Use case to optimize for' },
        limit: { type: 'number', description: 'How many models to return (default 3)' },
      },
      required: ['case'],
    },
  },
]

async function callTool(name, args = {}) {
  if (name === 'nan_credits') {
    const snap = await creditsSnapshot(resolveKey())
    return { content: [{ type: 'text', text: JSON.stringify(snap, null, 2) }], isError: !snap.ok }
  }
  if (name === 'nan_recommend') {
    const picks = recommend(args.case, args.limit ?? 3)
    return { content: [{ type: 'text', text: JSON.stringify(picks, null, 2) }] }
  }
  throw new Error(`unknown tool ${name}`)
}

import { pathToFileURL } from 'node:url'

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
const reader = process.stdin
let buffer = ''
reader.setEncoding('utf8')
if (isMain) reader.on('data', (chunk) => {
  buffer += chunk
  let idx
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx).trim()
    buffer = buffer.slice(idx + 1)
    if (!line) continue
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      continue
    }
    handle(msg).catch(() => {})
  }
})

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n')
}

async function handle(msg) {
  const { id, method, params } = msg
  if (method === 'initialize') {
    send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion ?? '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'nan-usage', version: '0.12.0' } } })
    return
  }
  if (method === 'notifications/initialized') return
  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
    return
  }
  if (method === 'tools/call') {
    try {
      const result = await callTool(params?.name, params?.arguments ?? {})
      send({ jsonrpc: '2.0', id, result })
    } catch (e) {
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: String(e?.message ?? e) }], isError: true } })
    }
    return
  }
  if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } })
}