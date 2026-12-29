<div align="center">

<img src="media/icon.png" width="88" alt="NaN Usage logo" />

# NaN Usage for Orca

**Créditos, consumo y inteligencia de modelos de [NaN Builders](https://nan.builders), dentro de [Orca](https://orca.dev).**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Orca](https://img.shields.io/badge/Orca-%E2%89%A51.4.274-8b5cf6)](https://orca.dev)
[![Release](https://img.shields.io/github/v/release/svg153/orca-plugin-nan-usage)](https://github.com/svg153/orca-plugin-nan-usage/releases)
[![Tests](https://img.shields.io/badge/tests-30%2F30-22c55e)](#development)

[Demo](#demo) · [Features](#features) · [Install](#install) · [Model intelligence](#model-intelligence) · [Privacy](#privacy--security) · [Roadmap](#roadmap)

</div>

---

## Demo

<img src="media/demo.gif" width="720" alt="Demo animada de NaN Usage: resumen, días, tendencia, modelos y coste" />

▶️ **[Vídeo completo (MP4, 23 s)](media/demo.mp4)** — recorrido con motion graphics por las cinco vistas.
Las cifras son las de una cuenta real de demostración; **nunca se muestra la API key ni ningún secreto**.

## Screenshots

| Resumen | Días |
|---|---|
| <img src="media/screenshot-light.png" width="420" alt="Resumen: KPIs, breakdown de cache, créditos y proyección" /> | <img src="media/screenshot-dias.png" width="420" alt="Días: columnas apiladas por modelo" /> |
| **Tendencia** | **Modelos** |
| <img src="media/screenshot-tendencia.png" width="420" alt="Tendencia: multi-línea de tokens por día" /> | <img src="media/screenshot-modelos.png" width="420" alt="Modelos: recomendador y catálogo inteligente" /> |

<img src="media/screenshot-coste.png" width="420" alt="Coste: comparativa contra otros providers" />

## Features

- **Status bar item** — `NaN 5.9k/14.0k cr · 42%` con tono según consumo (success / warning / danger),
  tooltip con periodo y top de modelos, y clic para refrescar. Como el usage de Copilot/Codex, pero para NaN.
- **Dashboard HTML** con el design system de Orca (tokens `--orca-*`, light & dark):
  - **Resumen** — KPIs (total / 30 d / 24 h), *usage breakdown* (cache hit rate + créditos new-input /
    from-cache / responses), créditos del periodo con donut de marca y badges `ZDR` / `EXT` / `FREE`,
    y **proyección de gasto** (burn-rate: ritmo, % al cierre, días hasta agotar).
  - **Días** — columnas apiladas por día con **color real por modelo**, leyenda clicable para aislar,
    rangos 7/14/mes, tooltip y **export CSV**.
  - **Tendencia** — multi-línea de tokens/día por modelo (30 d) con **crosshair** y leyenda.
  - **Modelos** — **recomendador por caso de uso** + catálogo inteligente (ver abajo).
  - **Coste** — tu uso estimado a precios de lista de otros providers (24 h / 30 d / mes).
  - **Clave** — guardado cifrado en el secret store de Orca.
- **Alertas nativas** al cruzar umbrales de créditos (70/90 %, configurables) y al alcanzar el
  **límite por modelo** (`limit_reached`); se rearman solas, no spamean.
- **Subagentes por casuística** — lanza un agente (Pi / Copilot CLI) ya configurado con el modelo
  recomendado para la tarea (`agent.launch` + hook `agent.launch.before`).
- **Integración con el ecosistema Orca** — al terminar un agente (`agent.status.changed`) refresca
  créditos y avisa si cruzó umbrales; atajo `Mod+Alt+N`.
- **i18n ES/EN**, tabs accesibles con teclado, y **sin telemetría**.

## Install

1. Orca **≥ 1.4.274** y una cuenta de NaN con API key.
2. **Settings → Plugins → ⋯ → Add plugin → From a Git URL…** →
   `https://github.com/svg153/orca-plugin-nan-usage` (elige el último tag) → **Install**.
3. Revisa y aprueba los permisos (worker Node con tu acceso de usuario + storage + settings +
   notificaciones + secrets + lanzar agentes).
4. Guarda tu API key en la pestaña **Clave** (o usa `NAN_API_KEY`, o el `providers.json` de Copilot CLI).

## Model intelligence

Cada modelo de NaN cuesta distinto y sirve para cosas distintas. El plugin lo pone fácil:

- **Recomendador**: elige un caso (Código, Agentes, **Planificador**, Razonamiento, Barato-rápido,
  Visión, Documentos largos, Día a día) y obtén un top-3 con rationale, ordenado
  *free → calidad → coste*.
- **Catálogo inteligente**: filtra y ordena por **menor coste / mejor calidad / más gasto del mes**;
  coste efectivo `cr/1M` observado de tu usage real, blend de rates publicados, tier, capacidades
  (👁 / 🧠 / 🔧), contexto y badges.
- **Fuentes** (curadas y fechadas, no inventadas): [`nan.builders/model-guide`](https://nan.builders/model-guide)
  y `/credits` (rates, badges, casos), `GET /v1/models` (capacidades), [`models.dev`](https://models.dev)
  (USD de referencia). Mismo enfoque que [`copilot-model-router`](https://github.com/svg153/copilot-model-router).
- Los modelos nuevos que aparezcan en tu usage entran como fila provisional para no desaparecer del
  ranking; se catalogan en [`src/model-intel.ts`](src/model-intel.ts).

## Settings

`Settings → Plugins → NaN Usage`:

| Key | Default | Qué hace |
|---|---|---|
| `refreshMinutes` | 5 | Intervalo de sondeo a `/v1/usage` (1–60) |
| `warnPercent` | 70 | % que dispara el aviso |
| `criticalPercent` | 90 | % que dispara la alerta crítica |
| `baseUrl` | `https://api.nan.builders/v1` | Endpoint (validado: solo https, o localhost en dev) |

## Privacy & security

- **La API key nunca sale de tu máquina**: se guarda cifrada en el secret store de Orca
  (`secrets:own`, keyring del SO) o se lee de tu entorno / `providers.json`. No va a código, logs,
  storage ni snapshots.
- **Sin telemetría, sin analytics, sin red desde el panel** (CSP del frame). El worker solo habla con
  la API de NaN y, para inteligencia, con fuentes públicas cacheadas.
- `baseUrl` se valida para que un valor malicioso no exfiltre la Bearer key a otro origen.
- El perfil `trusted-worker` ejecuta Node con tu acceso de usuario: instala solo si confías en este
  repo y sus releases (modelo estándar de plugins con worker).

## Development

```bash
orca plugin validate .     # manifiesto + contribuciones
orca plugin test .         # 30 tests (worker + helpers + launch + intel)
orca plugin dev reload .   # recarga en desarrollo (nuevas capabilities → nueva huella)
orca plugin logs local.nan-usage
orca plugin shot local.nan-usage --panel nan-usage   # verificación visual (check no renderiza html)
```

Estructura: `src/worker.ts` (fetch/caché/alertas/hooks), `src/ui.ts` + `panel.html` (frame HTML),
`src/view.ts` / `src/format.ts` / `src/model-intel.ts` / `src/launch.ts` / `src/i18n.ts` (helpers puros),
`src/*.test.ts` (tests). Sin build step: Orca transpila TS/JSX al cargar.

## Roadmap

- MCP server (`nan_credits` / `nan_recommend`) para que cualquier agente consulte sin salir de su harness.
- Automations: informe de créditos programado.
- Tema NaN para app/terminal; multi-perfil / multi-key; vista de agentes activos con su modelo/gasto.
- Ver matriz completa de capacidades en [`home-infra`](https://github.com/svg153/home-infra) (privado) o
  en la documentación de plugins de Orca.

## Contributing

Issues y PRs bienvenidos. Mantén los tests en verde (`orca plugin test .`) y el manifiesto válido
(`orca plugin validate .`). Para añadir un modelo nuevo a la inteligencia, edita `src/model-intel.ts`.

## Brand

El isotipo **N** (cian→magenta) es la marca de **NaN Builders**, servida por `nan.builders`; se usa aquí
solo para identificar compatibilidad. El logotipo y la marca pertenecen a NaN Builders / Helmcode;
este plugin es community-maintained, no una obra oficial suya.

## License

[MIT](LICENSE) © svg153