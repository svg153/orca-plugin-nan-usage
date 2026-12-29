// Panel lateral "NaN Usage": créditos del periodo, ritmo diario por modelo, desglose y clave.
// Sin build step: Orca quita los tipos y compila el JSX al cargar el panel.
//
// Diseño (v0.4.0): el frame de Orca no da color custom, solo tonos semánticos, así que la
// paleta por modelo es top-4 + «otros» = 5 tonos (success/warning/danger/accent/neutral),
// con Tabs para meter más datos en menos espacio (mismo patrón que el pulse del nan-cli).
import {
  Badge,
  Button,
  Callout,
  Heading,
  Input,
  Progress,
  Row,
  Stack,
  Tab,
  Tabs,
  Text,
  atom,
  plugin,
  read,
  set,
  type PanelContext,
} from 'orca'
import { daySegments, fmtNum, legendOf, percentOf, spark, toneFor } from './format'
import type { NanUsageSnapshot } from './protocol'

/** Último snapshot conocido; null hasta que el worker responde. */
const snapshot = atom<NanUsageSnapshot | null>(null)
/** Evita doble clic en "Actualizar" mientras hay un fetch en vuelo. */
const busy = atom(false)
/** Origen de la API key que reportó el worker. */
const keyStatus = atom<string | null>(null)
/** Borrador del input de clave (nunca se persiste en el panel). */
const keyDraft = atom('')
/** Error de `key.set` (p. ej. keyring no disponible), mostrado en el panel. */
const keyError = atom<string | null>(null)
/** Tab activa del panel. */
const tab = atom('resumen')

const KEY_SOURCE_LABEL: Record<string, string> = {
  secret: 'secret store del plugin (secrets:own)',
  env: 'variable de entorno NAN_API_KEY',
  'providers.json': '~/.copilot/providers.json (BYOK Copilot CLI)',
  none: 'ninguna — guárdala abajo',
}

/** Etiqueta legible del origen de la clave (fuera del JSX: el runtime de Orca valida
 *  los hijos y rechaza expresiones ternarias con ?? como child). */
export function keySourceLabel(status: string | null): string {
  if (status === null) return '…'
  return KEY_SOURCE_LABEL[status] ?? status
}

async function doRefresh(): Promise<void> {
  set(busy, true)
  try {
    const s = await plugin.request('usage.refresh', {}, { timeoutMs: 30_000 })
    set(snapshot, s)
  } finally {
    set(busy, false)
  }
}

async function saveKey(): Promise<void> {
  const value = read(keyDraft)
  if (value.trim() === '') return
  const answer = await plugin.request('key.set', { value }, { timeoutMs: 15_000 })
  set(keyStatus, answer.source)
  set(keyError, answer.error ?? null)
  set(keyDraft, '')
}

/** Se ejecuta una vez antes del primer render; lo que se subscribe termina con el panel. */
export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('usage.changed', ({ snapshot: s }) => set(snapshot, s)))
  void plugin
    .request('usage.get', {}, { timeoutMs: 30_000 })
    .then((s) => set(snapshot, s))
    .catch(() => undefined)
  void plugin
    .request('key.status', {}, { timeoutMs: 10_000 })
    .then((s) => set(keyStatus, s.source))
    .catch(() => undefined)
}

export default function Panel() {
  const s = read(snapshot)
  const isBusy = read(busy)
  const p = percentOf(s)
  const history = s?.history ?? []
  const legend = history.length > 0 ? legendOf(history) : []

  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>NaN Usage</Heading>
        <Badge tone={toneFor(p)}>{p === null ? '—' : `${p}%`}</Badge>
      </Row>

      {s && !s.ok ? <Badge tone="danger">{s.error ?? 'Error desconocido'}</Badge> : null}

      <Row gap="xs">
        <Button onPress={doRefresh}>{isBusy ? 'Actualizando…' : 'Actualizar'}</Button>
      </Row>

      <Tabs label="Vista" value={read(tab)} onChange={(v) => set(tab, v)}>
        <Tab value="resumen" label="Resumen" icon="gauge">
          <Stack gap="xs">
            {s?.credits ? (
              <>
                <Text>
                  {fmtNum(s.credits.used)} / {fmtNum(s.credits.allowance)} créditos · quedan{' '}
                  {fmtNum(s.credits.remaining)}
                </Text>
                <Progress
                  label="Créditos del periodo"
                  value={p === null ? 0 : Math.max(0, Math.min(100, p))}
                />
                <Text muted size="xs">
                  Periodo {s.credits.periodStart} → {s.credits.periodEnd}
                  {s.credits.frozen ? ' · CONGELADO' : ''} · actualizado{' '}
                  {new Date(s.fetchedAt).toLocaleTimeString()}
                </Text>
                {s.totals ? (
                  <Text muted size="xs">
                    Ventana: {fmtNum(s.totals.totalTokens)} tokens ·{' '}
                    {s.totals.apiRequests.toLocaleString('es-ES')} peticiones ·{' '}
                    {fmtNum(s.totals.credits)} créditos
                  </Text>
                ) : null}
                {history.length > 0 ? (
                  <Text muted size="xs">
                    Ritmo diario ({history.length} días): {spark(history.map((h) => h.credits))}
                  </Text>
                ) : null}
              </>
            ) : (
              <Text muted>Cargando…</Text>
            )}
          </Stack>
        </Tab>

        <Tab value="dias" label="Días" icon="calendar">
          <Stack gap="xs">
            {history.length === 0 ? (
              <Text muted>Sin histórico todavía: el worker guarda los días al refrescar.</Text>
            ) : (
              <>
                <Text muted size="xs">
                  Créditos por día · color = modelo (top 4 + otros):
                </Text>
                <Row gap="xs">
                  {legend.map((l) => (
                    <Row key={l.model} gap="xs">
                      <Badge tone={l.tone}>●</Badge>
                      <Text size="xs">{l.model}</Text>
                    </Row>
                  ))}
                </Row>
                {history.map((h) => (
                  <Row key={h.date} gap="xs">
                    <Text size="xs">{h.date.slice(5)}</Text>
                    <Row gap="xs">
                      {daySegments(h.parts, legend).map((seg) => (
                        <Badge key={seg.model} tone={seg.tone}>
                          {fmtNum(seg.credits)}
                        </Badge>
                      ))}
                    </Row>
                    <Text muted size="xs">{fmtNum(h.credits)} cr</Text>
                  </Row>
                ))}
              </>
            )}
          </Stack>
        </Tab>

        <Tab value="modelos" label="Modelos" icon="bot">
          <Stack gap="xs">
            {s?.byModel && s.byModel.length > 0 ? (
              <>
                <Text muted size="xs">Por modelo (ventana):</Text>
                {s.byModel.slice(0, 12).map((m) => (
                  <Row key={m.model} justify="between">
                    <Text size="xs">{m.model}</Text>
                    <Text muted size="xs">
                      {fmtNum(m.credits)} cr · {fmtNum(m.totalTokens)} tok ·{' '}
                      {m.apiRequests.toLocaleString('es-ES')} req
                    </Text>
                  </Row>
                ))}
              </>
            ) : (
              <Text muted>Sin desglose por modelo en este snapshot.</Text>
            )}
            {s?.modelLimits && s.modelLimits.length > 0 ? (
              <>
                <Text muted size="xs">Límites por modelo (API):</Text>
                {s.modelLimits.filter((l) => l.limitReached || l.limitCredits !== null).length ===
                0 ? (
                  <Text muted size="xs">Sin límites activos por modelo (nan los trackea).</Text>
                ) : (
                  s.modelLimits.map((l) => (
                    <Row key={l.model} justify="between">
                      <Text size="xs">{l.model}</Text>
                      <Text muted size="xs">
                        {fmtNum(l.usedCredits)} cr
                        {l.limitCredits !== null ? ` / ${fmtNum(l.limitCredits)} cr` : ' · sin límite'}
                        {l.limitReached ? ' · LÍMITE ALCANZADO' : ''}
                      </Text>
                    </Row>
                  ))
                )}
              </>
            ) : null}
          </Stack>
        </Tab>

        <Tab value="clave" label="Clave" icon="settings">
          <Stack gap="xs">
            {read(keyStatus) === 'none' || read(keyDraft) !== '' ? (
              <Callout tone="warning" title="Falta la API key">
                Pégala abajo y pulsa «Guardar clave». Se guarda cifrada en el secret store de Orca
                (keyring del SO) y tiene preferencia sobre la variable de entorno.
              </Callout>
            ) : null}
            <Text muted size="xs">
              Clave de API — fuente actual: {keySourceLabel(read(keyStatus))}
            </Text>
            <Input
              label="API key de NaN"
              type="password"
              placeholder="nan-…"
              value={read(keyDraft)}
              onChange={(v) => set(keyDraft, v)}
              onSubmit={() => void saveKey()}
            />
            <Row gap="xs">
              <Button onPress={() => void saveKey()}>Guardar clave</Button>
            </Row>
            {read(keyError) !== null ? (
              <Text tone="danger" size="xs">
                {read(keyError)}
              </Text>
            ) : null}
            <Text muted size="xs">
              Se guarda cifrada en el secret store de Orca y tiene preferencia sobre la variable de
              entorno y el providers.json.
            </Text>
          </Stack>
        </Tab>
      </Tabs>

      <Text muted size="xs">
        Fuente: GET /v1/usage · refresh, umbrales de aviso y base URL en Settings → NaN Usage.
      </Text>
    </Stack>
  )
}