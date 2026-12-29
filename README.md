# NaN Usage — plugin de Orca

Créditos y consumo de [NaN Builders](https://nan.builders) en la **barra de estado de Orca**
(igual que el usage de Copilot/Codex), con panel lateral de detalle por modelo, alertas de
umbral y límites por modelo.

## Qué hace

- **Item de barra de estado** (`contributes.statusBarItems`): `NaN 5.9k/14.0k cr · 42%` con icono
  `blocks` (el enum de la barra no admite imágenes/SVG custom; ver «Iconos y marca») y tono según
  el % consumido (success <70, warning 70-90, danger >90). Tooltip con el periodo, usados,
  restantes y el top-3 de modelos. Al pulsarlo se ejecuta el refresh forzado.
- **Worker** (`trusted-worker`, arranca al activar el plugin y vive mientras esté habilitado):
  consulta `GET /v1/usage` (ventana = mes actual) cada `refreshMinutes` y cachea el snapshot en su
  storage propio (`storage:own`). Los snapshots de error nunca cuentan como frescos.
- **Alertas de umbral** (`notifications:show`): notificación nativa al cruzar `warnPercent` (70%)
  y `criticalPercent` (90%); se rearman al bajar del umbral, no spamean. Además, **alerta por
  límite de modelo alcanzado** (`credits.model_limits[].limit_reached`), una vez por modelo y
  re-armada cuando deja de estar alcanzado.
- **Panel lateral "NaN Usage"** (`ui: "html"`, página real con CSS sobre los tokens `--orca-*`,
  siguiendo el design system del dashboard oficial de NaN): cabecera con el **isotipo oficial** y
  tabs para meter más datos en menos espacio:
  - **Resumen**: **KPI cards** (total / 30 d / 24 h tokens), **usage breakdown** (cache hit rate +
    créditos new-input / from-cache / responses estimados con los rates publicados, barra apilada),
    **créditos del periodo** con donut de degradado de marca + lista por modelo con badges
    ZDR/EXT/FREE y countdown de renovación, y **proyección de gasto** (burn-rate).
  - **Días**: columnas apiladas por día con color real por modelo, leyenda clicable para aislar,
    selector de rango (7/14/mes), tooltip y **export CSV**.
  - **Tendencia**: **multi-línea** de tokens/día por modelo (30 d) con leyenda de colores.
  - **Modelos**: **recomendador por caso de uso** (top-3 con rationale) + **catálogo inteligente**
    filtrable/ordenable (coste efectivo cr/1M, blend publicado, tier de calidad, casos de uso,
    capacidades 👁/🧠/🔧, contexto, gasto del mes, badges ZDR/EXT/FREE).
  - **Coste**: **cost-comparison** — tu uso estimado a precios de lista de otros vendors
    (Anthropic/OpenAI/Google, vía models.dev) para 24 h / 30 d / mes.
  - **Clave**: input `password` + secret store.
  Tabs accesibles (`role=tablist`) con persistencia en `localStorage` y navegación con teclado.
  El frame HTML sí da color libre (a diferencia del runtime `components`, limitado a tonos).
- **Clave en el secret store de Orca** (`secrets:own`): input `password` en el panel para guardar la
  API key cifrada; orden de búsqueda: secret store → `NAN_API_KEY` → `providers.json`.
- **Comando** `NaN Usage: actualizar créditos` (paleta + item de barra): refresh forzado.

## Settings (Settings → Plugins → NaN Usage)

| Key | Default | Qué hace |
|---|---|---|
| `refreshMinutes` | 5 | Intervalo del sondeo a `/v1/usage` (1-60) |
| `warnPercent` | 70 | % de créditos que dispara el aviso |
| `criticalPercent` | 90 | % de créditos que dispara la alerta crítica |
| `baseUrl` | `https://api.nan.builders/v1` | Endpoint de la API |

Cambiar cualquier setting re-arra el intervalo y refresca al instante.

## Instalación

1. Orca ≥ **1.4.274** y una cuenta de NaN con API key.
2. **Settings → Plugins → ⋯ → Add plugin → From a Git URL…**:
   `https://github.com/svg153/orca-plugin-nan-usage` (elige el tag `v0.5.0`) → Install.
3. Revisa el acceso que pide (worker Node con tu acceso de usuario + storage + settings +
   notificaciones + secrets) y apruébalo.
4. **Clave de API**, en este orden de preferencia:
   1. Secret store del plugin (`secrets:own`) — guárdala desde el panel (input `password`).
   2. `process.env.NAN_API_KEY` (variable de entorno del proceso de Orca).
   3. Fallback: `providers[].apiKey` con `name === "nan"` en `~/.copilot/providers.json`
      (BYOK de Copilot CLI; `providers` es un array, no un map).
5. El item de la barra aparece en cuanto el worker refresca (inmediato al activar).

## Clave de API: de dónde sale, dónde vive y dónde se deja

El worker (`resolveKey` en `src/worker.ts`) busca la clave en este orden:

1. **Secret store del plugin** (`secrets:own`): fichero cifrado de Orca protegido en reposo por
   el keyring del SO (`secrets.protection: os-keyring`; en Linux sin key store el `set` falla y el
   plugin lo reporta en el panel). Se guarda desde el panel (input `password` → «Guardar clave»).
   Es el origen recomendado para personas terceras.
2. **Variable de entorno `NAN_API_KEY`** del proceso de Orca: útil en headless, CI o hosts remotos
   donde no hay UI ni keyring.
3. **`~/.copilot/providers.json`** (`providers[].apiKey` con `name === "nan"`): fallback silencioso
   para quien ya usa Copilot CLI con BYOK nan; en otras máquinas simplemente no existe.

Si no hay clave en ningún origen (`missingKey`): la barra de estado muestra
`NaN: falta API key` en tono warning con tooltip que indica dónde guardarla, y el panel enseña un
`Callout` de warning con el input. No hay prompt nativo del host para secretos de plugin
(`secrets` solo expone `get/set/delete`): el prompt lo pone la UI del plugin, el mismo patrón que
`showInputBox` + `context.secrets` en extensiones de VS Code.

Notas por entorno:

- **Windows / macOS con keyring**: opción 1 (secret store), opción 2 como alternativa.
- **Linux sin key store** (`secrets.protection: unavailable`): usa la opción 2; el plugin degrada
  con un mensaje explícito en vez de fallar en silencio.
- **Project Secrets de Orca** (Project Settings → Secrets & environment: keychain/Electron
  safeStorage, AWS Secrets Manager, 1Password): Orca los inyecta como env en terminales, agents y
  hooks, pero **no está documentado que los workers de plugins los reciban**, así que el plugin no
  depende de ellos (ni los necesita: `secrets:own` cubre el caso interactivo).
- **Nunca** la clave va a código, storage del plugin, logs ni snapshots cacheados.
- **`settings.baseUrl` se valida** (`sanitizeBaseUrl`): solo `https://` (o `http://localhost`
  para dev); cualquier otro valor cae al default, así un valor de settings malicioso no puede
  exfiltrar la Bearer key a otro origen.
- **`/v1/usage` se pagina** (100 filas por página + `next_cursor`): el worker sigue hasta 20
  páginas, así que `byModel` e histórico no se truncan en meses pesados.

## Seguridad

- El perfil `trusted-worker` ejecuta Node.js **con el acceso de tu usuario**: aprueba el plugin
  solo si confías en este repo y en sus releases (el mismo modelo que cualquier plugin con worker).
- **La clave no vive en el código ni en el storage del plugin**: se lee en runtime del secret store
  de Orca (cifrado, ámbito del plugin), de tu entorno o de tu `providers.json`.
- La forma de `/v1/usage` puede cambiar (nan no la versiona públicamente); si algo se rompe,
  revisa [nan.builders/docs/api](https://nan.builders/docs/api#tag/usage).

## Desarrollo y verificación

```bash
orca plugin validate .            # manifiesto + contribuciones
orca plugin test .                # tests (worker + panel, sin red)
orca plugin check .               # render del panel por escenario
orca plugin dev load . --approve <fingerprint>   # primera carga en desarrollo
orca plugin dev reload .          # recarga tras cambios (nuevas capabilities → nueva huella)
orca plugin logs local.nan-usage  # logs del worker
orca plugin shot local.nan-usage --panel nan-usage   # panel tal y como Orca lo dibuja
orca plugin shot local.nan-usage --status-bar        # barra (la ventana oculta del shot puede
                                                     # no reflejar statusBar.update en vivo)
```

Gotchas del frame HTML (aprendidos a golpes):

- El bridge es `window.orca` (congelado): `orca.plugin.request(name, input, {timeoutMs})` y
  `orca.plugin.on(event, cb)`; los tokens de tema llegan como CSS custom properties `--orca-*`.
- Assets por URL relativa (`media/icon.png`, `src/ui.ts`); **sin red propia** (CSP del frame):
  todo lo que no esté en la carpeta del plugin, `data:` o `blob:` falla.
- `orca plugin check` no renderiza paneles `html` («No components panels… to check»): la
  verificación visual es `orca plugin shot <key> --panel <id>`.
- El runtime `components` (si se usa) lee átomos con `read()` y cambia Tabs con
  `view.select({type:'Tabs'}, value)`; `mockHost` rechaza payloads con `undefined`.
- El panel es sandboxed: no puede importar `node:*` de `worker.ts` (de ahí `src/format.ts`/`view.ts`).

## Iconos y marca

Tres sitios, tres formatos distintos:

| Sitio | Formato | Qué usamos |
|---|---|---|
| Página del plugin (`icon` del manifest) | PNG/WEBP cuadrado ≥128, ≤256 KB | isotipo oficial `media/icon.png` |
| Activity bar / tab del panel (`panels[].icon`) | nombre built-in **o** objeto SVG inline `{path, viewBox, mode}` (manifest v2, ≥1.4.274) | path de la **N pixelada** en `mode: fill` |
| Barra de estado (`statusBarItems[].icon` / `statusBar.update`) | **solo enum** de iconos built-in (sin imágenes ni SVG) | `blocks` (lo más cercano al espíritu pixel de la marca) |

El isotipo N (cian→magenta sobre oscuro) es la marca de NaN Builders, servida por
`nan.builders` (`apple-touch-icon.png`); se usa aquí solo para identificar compatibilidad.
El logotipo y la marca pertenecen a NaN Builders / Helmcode; este plugin no es obra oficial suya.

## Estructura

| Fichero | Rol |
|---|---|
| `orca-plugin.json` | manifiesto v2 (trusted-worker, statusBarItems, command, panel, settings) |
| `src/protocol.ts` | contrato panel↔worker: `usage.get`, `usage.refresh`, `key.set`, `key.status`, evento `usage.changed` |
| `src/worker.ts` | fetch `/v1/usage`, caché, `statusBar.update`, alertas, settings, `resolveKey` (secrets→env→providers.json), handlers |
| `src/format.ts` | helpers puros (`fmtNum`, `statusText/Tone/Tooltip`, `percentOf`, `toneFor`, `crossingAlerts`, `rankModels`, `legendOf`, `daySegments`, `spark`) — sin `node:*` |
| `src/view.ts` | helpers puros de la vista HTML (`colorsFor`, `stacksFor`, `areaPaths`, `donut`, `esc`, `projection`, `historyCsv`) |
| `panel.html` + `src/ui.ts` | panel HTML/CSS (frame aislado) y su lógica contra `window.orca` |
| `src/worker.test.ts`, `src/view.test.ts` | tests (worker + helpers de vista) |

## API de nan

`GET https://api.nan.builders/v1/usage?start_date=…&end_date=…` (Bearer key; ventana ≤90 días,
30 req/min, **paginación** de 100 filas con `has_more`/`next_cursor`). Devuelve `data[]` (filas día×modelo), `totals` (+`by_model`), `all_time` y `credits`
(`allowance`, `used`, `remaining`, `pack_credits`, `frozen`, `model_limits` por modelo con
`limit_credits`/`limit_reached`).

## Inteligencia de modelos: fuentes y actualización

`src/model-intel.ts` es una tabla **curada y fechada** (no se inventa en runtime):

- **Rates cr/1M (input/cached/output), badges ZDR/EXT y caso de uso**: `nan.builders/model-guide`
  y `/credits` (públicos). Los rates no publicados quedan `null` y el coste efectivo se calcula
  del usage real (`credits / total_tokens`).
- **Capacidades reales** (vision, reasoning, tool calling, contexto): `GET /v1/models` (worker,
  cacheado 24 h).
- **Precio USD de referencia** para cost-comparison: tabla de lista estilo `models.dev`
  (`COST_REFERENCE`), estimación sin descuentos de cache.
- **Calidad / tier**: curado de las notas de calidad/precio de `model-guide`. El mismo enfoque
  que `svg153/copilot-model-router` (cruza models.dev + chinese-llm-benchmark + showdown en
  `models-enriched.json`); aquí se mantiene una tabla ligera para no depender de red en el frame.

Cuando NaN publique un modelo nuevo, el worker lo recoge del usage como **fila provisional**
(«sin catalogar») para que no desaparezca del ranking; añadir su fila a `model-intel.ts` le da
Casos de uso, tier y rates. El recomendador (`recommendFor`) ordena por free → tier → coste.

## Subagentes por casuística (v0.8)

Orca **no** permite definir harnesses/subagentes nuevos desde un plugin (`contributes.agentHarnesses`
está reservado y debe ir vacío). Pero **sí permite lanzar agentes existentes**: `agent.launch`
(capability `agent:launch`) arranca el CLI de un agente en un terminal con un prompt, y el hook
`agent.launch.before` puede modificar `command`/`env` de ese lanzamiento.

Implementado: en el recomendador, cada pick tiene un botón **«Lanzar»** y un selector de agente
(Pi / Copilot CLI). Al pulsarlo, el worker arma el modelo (`pendingArm` en memoria), llama
`agent.launch` en el workspace enfocado (`workspace.readContext`, capability `workspace:read`), y el
hook `agent.launch.before` inyecta la config del modelo para ese lanzamiento y consume el arm:

- **Pi**: env `PI_PROVIDER=nan` + `PI_MODEL=<id>`.
- **Copilot CLI**: sufijo de comando ` --model nan/<id>` (BYOK nan).
- Otros agentes: se lanzan **sin** inyección (eliges modelo en su propio config); `launchInjectionFor`
  devuelve null y el hook pasa.

El arm caduca a los 60 s y solo coincide con el agente/workspace armado, para no secuestrar
lanzamientos ajenos. `onError: "pass"` para que un fallo del hook nunca bloquee un lanzamiento.
Requiere capabilities `agent:launch` + `workspace:read` y el hook (reaprobación al instalar).

## License

MIT — ver [LICENSE](LICENSE).