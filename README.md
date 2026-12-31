<div align="center">

<img src="media/icon.png" width="88" alt="NaN Usage logo" />

# NaN Usage for Orca

**Credits, usage and model intelligence for [NaN Builders](https://nan.builders), inside [Orca](https://orca.dev).**

*Unofficial community plugin — not affiliated with or endorsed by NaN Builders / Helmcode.*

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Orca](https://img.shields.io/badge/Orca-%E2%89%A51.4.274-8b5cf6)](https://orca.dev)
[![Release](https://img.shields.io/github/v/release/svg153/orca-plugin-nan-usage)](https://github.com/svg153/orca-plugin-nan-usage/releases)
[![Tests](https://img.shields.io/badge/tests-34%2F34-22c55e)](#development)
[![CI](https://github.com/svg153/orca-plugin-nan-usage/actions/workflows/ci.yml/badge.svg)](https://github.com/svg153/orca-plugin-nan-usage/actions/workflows/ci.yml)

[Demo](#demo) · [Features](#features) · [Install](#install) · [Model intelligence](#model-intelligence) · [Privacy](#privacy--security) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Roadmap](#roadmap)

</div>

---

## Demo

<img src="media/demo.gif" width="720" alt="Animated demo of NaN Usage: overview, days, trend, models and cost" />

▶️ **[Full video (MP4, 23 s)](media/demo.mp4)** — motion-graphics walkthrough of the five views.
Figures are aggregate metrics from a demo account; **the API key and any secret are never shown**.

## Screenshots

| Overview | Days |
|---|---|
| <img src="media/screenshot-light.png" width="420" alt="Overview: KPIs, cache breakdown, credits and projection" /> | <img src="media/screenshot-dias.png" width="420" alt="Days: stacked columns per model" /> |
| **Trend** | **Models** |
| <img src="media/screenshot-tendencia.png" width="420" alt="Trend: multi-line tokens per day" /> | <img src="media/screenshot-modelos.png" width="420" alt="Models: recommender and smart catalog" /> |

<img src="media/screenshot-coste.png" width="420" alt="Cost: comparison against other providers" />

## Features

- **Status bar item** — `NaN 5.9k/14.0k cr · 42%` with a tone by consumption (success / warning /
  danger), a tooltip with period and top models, and click-to-refresh. Like Copilot/Codex usage, but for NaN.
- **HTML dashboard** on Orca's design system (`--orca-*` tokens, light & dark):
  - **Overview** — KPIs (total / 30 d / 24 h), *usage breakdown* (cache hit rate + new-input /
    from-cache / responses credits), period credits with a brand-gradient donut and `ZDR` / `EXT` /
    `FREE` badges, and **spend projection** (burn-rate: pace, % at close, days until exhausted).
  - **Days** — stacked columns per day with a **real color per model**, click-to-isolate legend,
    7/14/month ranges, tooltips and **CSV export**.
  - **Trend** — multi-line tokens/day per model (30 d) with **crosshair** and legend.
  - **Models** — **use-case recommender** + smart catalog (below).
  - **Cost** — your usage estimated at other providers' list prices (24 h / 30 d / month).
  - **Key** — encrypted save into Orca's secret store.
- **Native alerts** on credit thresholds (70/90 %, configurable) and on **per-model limit reached**
  (`limit_reached`); they re-arm themselves and never spam.
- **Use-case subagents** — launch an agent (Pi / Copilot CLI) pre-configured with the model
  recommended for the task (`agent.launch` + `agent.launch.before` hook).
- **Orca ecosystem integration** — when an agent finishes (`agent.status.changed`) credits refresh
  and alerts fire if thresholds were crossed; shortcut `Mod+Alt+N`.
- **i18n EN/ES** (English default), keyboard-accessible tabs, and **no telemetry**.

## Install

1. Orca **≥ 1.4.274** and a NaN account with an API key.
2. **Settings → Plugins → ⋯ → Add plugin → From a Git URL…** →
   `https://github.com/svg153/orca-plugin-nan-usage` (pick the latest tag) → **Install**.
3. Review and approve the permissions (Node worker with your user access + storage + settings +
   notifications + secrets + launching agents).
4. Save your API key in the **Key** tab (or use `NAN_API_KEY`, or Copilot CLI's `providers.json`).

## Model intelligence

Every NaN model costs differently and suits different tasks. The plugin makes that actionable:

- **Recommender**: pick a case (Code, Agents, **Planner**, Reasoning, Cheap-fast, Vision, Long-doc,
  Everyday) and get a top-3 with rationale, ordered *free → quality → cost*.
- **Smart catalog**: filter and sort by **lowest cost / best quality / most spend this month**;
  observed effective `cr/1M` from your real usage, published-rate blend, tier, capabilities
  (👁 / 🧠 / 🔧), context and badges.
- **Sources** (curated and dated, never invented): [`nan.builders/model-guide`](https://nan.builders/model-guide)
  and `/credits` (rates, badges, cases), `GET /v1/models` (capabilities), [`models.dev`](https://models.dev)
  (reference USD). Same approach as [`copilot-model-router`](https://github.com/svg153/copilot-model-router).
- New models appearing in your usage enter as provisional rows so they never vanish from the
  ranking; catalogue them in [`src/model-intel.ts`](src/model-intel.ts).

## MCP server (v0.12)

The plugin contributes a stdio MCP server to Orca (`Settings → MCP servers → From plugins`),
so any agent Orca launches gets two tools while the plugin is enabled on that host:

| Tool | What it answers |
|---|---|
| `nan_credits` | Credit snapshot for the current period: allowance, used, remaining, frozen flag, top-5 models by credits. |
| `nan_recommend` | Top models for a use case (`code`, `agents`, `planner`, `reasoning`, `cheap`, `vision`, `docs`, `everyday`), free models first. |

The API key is **never** in the manifest (it is public): the server reads `NAN_API_KEY` from its
environment or falls back to Copilot CLI's `~/.copilot/providers.json`, same order as the worker.
Enable/disable it per agent and workspace in Orca's MCP settings.

## Settings

`Settings → Plugins → NaN Usage`:

| Key | Default | Effect |
|---|---|---|
| `refreshMinutes` | 5 | Poll interval for `/v1/usage` (1–60) |
| `warnPercent` | 70 | % that triggers the warning |
| `criticalPercent` | 90 | % that triggers the critical alert |
| `baseUrl` | `https://api.nan.builders/v1` | Endpoint that receives your API key (any https host, or http on localhost in dev) |

## Privacy & security

- **The API key is only sent to the configured `baseUrl`**, as a Bearer token. Locally it is encrypted
  in Orca's secret store (`secrets:own`, OS keyring) or read from your env / `providers.json`. It never
  goes into code, logs, storage or snapshots.
- **No telemetry, no analytics, no network from the panel** (frame CSP). The worker only talks to
  the configured API endpoint and, for intelligence, to cached public sources.
- Only the scheme of `baseUrl` is checked (https, or http on localhost). Any https host is accepted and
  receives your API key, so only configure an endpoint you trust.
- `modelId` is validated against a strict allowlist and `agent` against an allowlist before any
  command injection (see [SECURITY.md](SECURITY.md)).
- The `trusted-worker` profile runs Node with your user access: install only if you trust this repo
  and its releases (standard model for worker plugins).

## Development

```bash
npm install                # dev tooling (typecheck / lint / pure tests)
npm run typecheck          # tsc --noEmit (Orca types vendored in .orca/types)
npm run lint               # eslint (flat config)
npm run test:ci            # host-independent suites in CI (no Orca CLI needed)

orca plugin validate .     # manifest + contributions
orca plugin test .         # full suite (worker + frame, 34 tests)
orca plugin dev reload .   # dev reload (new capabilities → new approval fingerprint)
orca plugin logs local.nan-usage
orca plugin shot local.nan-usage --panel nan-usage   # visual check (check doesn't render html)
node ci/validate-manifest.mjs   # manifest + media policy (also in CI)
node ci/check-i18n.mjs            # i18n consistency (also in CI)
```

Layout: `src/worker.ts` (fetch/cache/alerts/hooks), `src/ui.ts` + `panel.html` (HTML frame),
`src/view.ts` / `src/format.ts` / `src/model-intel.ts` / `src/launch.ts` / `src/i18n.ts` (pure helpers),
`src/*.test.ts` (tests). No build step: Orca transpiles TS/JSX on load.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and [AGENTS.md](AGENTS.md) for agent rules.

## Roadmap

- MCP server (`nan_credits` / `nan_recommend`) so any agent can query without leaving its harness.
- Automations: scheduled credit reports.
- NaN theme for app/terminal; multi-profile / multi-key; active-agents view with model/spend.

## Brand

This plugin uses **its own distinct mark** (a usage gauge/bars logo), not NaN Builders' official
isotype. "NaN" is referenced only to identify compatibility. The NaN name and logo belong to
NaN Builders / Helmcode; this is an unofficial community plugin.

## License

[MIT](LICENSE) © svg153