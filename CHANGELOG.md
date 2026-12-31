# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.12.0]

### Added
- **MCP server** (`mcp/server.mjs`, zero deps, stdio JSON-RPC) contributed via
  `contributes.mcpServers`: tools `nan_credits` (period snapshot + top models) and
  `nan_recommend` (use-case model picks, free-first). Key resolved at runtime from
  `NAN_API_KEY` or Copilot's providers.json — never in the public manifest.
- `mcp/server.test.mjs` (5 node:test cases) and engines bump to Orca `>=1.4.276`.

## [0.11.0] - 2026-12-29

### Security
- Strict `modelId` allowlist (`MODEL_ID_RE`) and `agent` allowlist before any command/env
  injection (`agent.launch.before` hook and `agent.launchWithModel`); invalid values are
  rejected instead of interpolated into shell commands (directory review #11).
- `baseUrl` validation (https-only, localhost for dev) prevents Bearer-key exfiltration.

### Changed
- Own distinct branding (usage gauge/bars) replaces the NaN official isotype in icon,
  cover and panel header; manifest and README state the plugin is an unofficial community
  plugin, not affiliated with or endorsed by NaN Builders / Helmcode.
- Repository internationalized: English README/CONTRIBUTING/AGENTS/SECURITY, English code
  comments and command titles; UI English-default with Spanish translation (i18n).
- Added CI (typecheck, lint, pure test suites, manifest/media policy, i18n consistency),
  release automation on tags, Dependabot, PR/issue templates, CODEOWNERS, editorconfig.

## [0.10.0] - 2026-12-29

### Added
- Ecosystem integration: refresh + alerts on `agent.status.changed`; `Mod+Alt+N` keybinding.

## [0.9.0] - 2026-12-29

### Added
- i18n EN/ES with language selector; crosshair on the multi-line chart; comparison windows
  (previous month and previous 30 d) with KPI deltas.

## [0.8.0] - 2026-12-29

### Added
- Use-case subagents: launch an existing agent (Pi / Copilot CLI) pre-configured with the
  recommended model via `agent.launch` + `agent.launch.before` hook.

## [0.7.0] - 2026-12-29

### Added
- Model intelligence: curated rates/use-cases/tiers from nan.builders, capabilities from
  `/v1/models`, observed effective cost from real usage; recommender and smart catalog;
  cost comparison against other providers.

## [0.6.0] - 2026-12-29

### Added
- Burn-rate projection, 7/14/month ranges, click-to-isolate legend, CSV export, per-model
  limit alerts.

## [0.5.0] - 2026-12-29

### Changed
- Panel rewritten as HTML (`ui:"html"`) with real per-model colors, brand gradient,
  tooltips, accessible tabs; inline-SVG panel icon.

## [0.4.0] - 2026-12-29

### Added
- Tabs (Overview/Days/Trend/Models/Key), daily history with per-model parts, defensive
  handling of old cached snapshots.

## [0.3.3] - 2026-12-29

### Changed
- Official NaN brand asset applied (later replaced by own mark in 0.11.0 per directory review).

## [0.3.2] - 2026-12-29

### Security
- `/v1/usage` pagination, `sanitizeBaseUrl`, per-worker refresh dedupe (WeakMap).

## [0.3.1] - 2026-12-29

### Added
- Guided first-run: status bar warning + panel callout when no API key; keyring-tolerant
  resolution.

## [0.3.0] - 2026-12-29

### Added
- Daily history (14 days) and API key in the Orca secret store (`secrets:own`).

[Unreleased]: https://github.com/svg153/orca-plugin-nan-usage/compare/v0.11.0...HEAD
[0.11.0]: https://github.com/svg153/orca-plugin-nan-usage/releases/tag/v0.11.0