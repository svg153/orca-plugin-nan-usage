# NaN Usage — plugin de Orca

Créditos y consumo de [NaN Builders](https://nan.builders) en la **barra de estado de Orca**
(igual que el usage de Copilot/Codex), con panel lateral de detalle por modelo, alertas de
umbral y límites por modelo.

## Qué hace

- **Item de barra de estado** (`contributes.statusBarItems`): `NaN 5.9k/14.0k cr · 42%` con icono
  gauge y tono según el % consumido (success <70, warning 70-90, danger >90). Tooltip con el
  periodo, usados, restantes y el top-3 de modelos. Al pulsarlo se ejecuta el refresh forzado.
- **Worker** (`trusted-worker`, arranca al activar el plugin y vive mientras esté habilitado):
  consulta `GET /v1/usage` (ventana = mes actual) cada `refreshMinutes` y cachea el snapshot en su
  storage propio (`storage:own`). Los snapshots de error nunca cuentan como frescos.
- **Alertas de umbral** (`notifications:show`): notificación nativa al cruzar `warnPercent` (70%)
  y `criticalPercent` (90%); se rearman al bajar del umbral, no spamean.
- **Panel lateral "NaN Usage"**: créditos del periodo (usados/quedan, periodo, congelado), totales
  de ventana (tokens, peticiones, créditos), tabla por modelo ordenada por créditos, estado de los
  **límites por modelo** que la API reporta (`credits.model_limits`) e **histórico diario** (últimos
  14 días) con barras nativas `Progress`.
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

1. Orca ≥ **1.4.248** y una cuenta de NaN con API key.
2. **Settings → Plugins → ⋯ → Add plugin → From a Git URL…**:
   `https://github.com/svg153/orca-plugin-nan-usage` (elige el tag `v0.3.0`) → Install.
3. Revisa el acceso que pide (worker Node con tu acceso de usuario + storage + settings +
   notificaciones + secrets) y apruébalo.
4. **Clave de API**, en este orden de preferencia:
   1. Secret store del plugin (`secrets:own`) — guárdala desde el panel (input `password`).
   2. `process.env.NAN_API_KEY` (variable de entorno del proceso de Orca).
   3. Fallback: `providers[].apiKey` con `name === "nan"` en `~/.copilot/providers.json`
      (BYOK de Copilot CLI; `providers` es un array, no un map).
5. El item de la barra aparece en cuanto el worker refresca (inmediato al activar).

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

Gotchas del frame del panel (aprendidos a golpes):

- Los átomos se leen con `read()` dentro del render; pasar el átomo crudo como child da
  `Object is not a valid child`.
- El panel es sandboxed: no puede importar `node:*` de `worker.ts` (de ahí `src/format.ts`).
- `mockHost` rechaza payloads con campos `undefined` (`invalid_params`): construye los objetos
  condicionalmente.

## Estructura

| Fichero | Rol |
|---|---|
| `orca-plugin.json` | manifiesto v2 (trusted-worker, statusBarItems, command, panel, settings) |
| `src/protocol.ts` | contrato panel↔worker: `usage.get`, `usage.refresh`, `key.set`, `key.status`, evento `usage.changed` |
| `src/worker.ts` | fetch `/v1/usage`, caché, `statusBar.update`, alertas, settings, `resolveKey` (secrets→env→providers.json), handlers |
| `src/format.ts` | helpers puros (`fmtNum`, `statusText/Tone/Tooltip`, `percentOf`, `toneFor`, `crossingAlerts`) — sin `node:*` para el frame del panel |
| `src/panel.tsx` | panel components (sin build step) |
| `src/worker.test.ts`, `src/panel.test.tsx`, `src/panel.check.ts` | tests y check |

## API de nan

`GET https://api.nan.builders/v1/usage?start_date=…&end_date=…` (Bearer key; ventana ≤90 días,
30 req/min). Devuelve `data[]` (filas día×modelo), `totals` (+`by_model`), `all_time` y `credits`
(`allowance`, `used`, `remaining`, `pack_credits`, `frozen`, `model_limits` por modelo con
`limit_credits`/`limit_reached`).

## License

MIT — ver [LICENSE](LICENSE).