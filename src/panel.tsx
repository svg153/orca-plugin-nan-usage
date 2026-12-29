// Panel lateral "NaN Usage": créditos del periodo, totales y desglose por modelo.
// Sin build step: Orca quita los tipos y compila el JSX al cargar el panel.
import {
  Badge,
  Button,
  Callout,
  Heading,
  Input,
  Progress,
  Row,
  Stack,
  Text,
  atom,
  plugin,
  read,
  set,
  type PanelContext,
} from 'orca'
import { fmtNum, percentOf, toneFor } from './format'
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
  ctx.subscriptions.push(
    plugin.on('usage.changed', ({ snapshot: s }) => set(snapshot, s)),
  )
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

  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>NaN Usage</Heading>
        <Badge tone={toneFor(p)}>{p === null ? '—' : `${p}%`}</Badge>
      </Row>

      {s && !s.ok ? (
        <Badge tone="danger">{s.error ?? 'Error desconocido'}</Badge>
      ) : s && s.credits ? (
        <>
          <Text>
            {fmtNum(s.credits.used)} / {fmtNum(s.credits.allowance)} créditos · quedan{' '}
            {fmtNum(s.credits.remaining)}
          </Text>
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
        </>
      ) : (
        <Text muted>Cargando…</Text>
      )}

      <Row gap="xs">
        <Button onPress={doRefresh}>{isBusy ? 'Actualizando…' : 'Actualizar'}</Button>
      </Row>

      {s?.byModel && s.byModel.length > 0 ? (
        <Stack gap="xs">
          <Text muted size="xs">
            Por modelo (ventana):
          </Text>
          {s.byModel.slice(0, 12).map((m) => (
            <Row key={m.model} justify="between">
              <Text size="xs">{m.model}</Text>
              <Text muted size="xs">
                {fmtNum(m.credits)} cr · {fmtNum(m.totalTokens)} tok ·{' '}
                {m.apiRequests.toLocaleString('es-ES')} req
              </Text>
            </Row>
          ))}
        </Stack>
      ) : null}

      {s?.modelLimits && s.modelLimits.length > 0 ? (
        <Stack gap="xs">
          <Text muted size="xs">
            Límites por modelo (API):
          </Text>
          {s.modelLimits.filter((l) => l.limitReached || l.limitCredits !== null).length === 0 ? (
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
        </Stack>
      ) : null}

      {s?.history && s.history.length > 0 ? (
        <Stack gap="xs">
          <Text muted size="xs">
            Créditos por día (últimos {s.history.length}):
          </Text>
          {(() => {
            const max = Math.max(...s.history.map((h) => h.credits), 1)
            return s.history.map((h) => (
              <Progress
                key={h.date}
                label={`${h.date} · ${fmtNum(h.credits)} cr`}
                value={Math.round((h.credits / max) * 100)}
              />
            ))
          })()}
        </Stack>
      ) : null}

      <Stack gap="xs">
        {read(keyStatus) === 'none' || read(keyDraft) !== '' ? (
          <Callout tone="warning" title="Falta la API key">
            Pégala abajo y pulsa «Guardar clave». Se guarda cifrada en el secret store de Orca
            (keyring del SO) y tiene preferencia sobre la variable de entorno.
          </Callout>
        ) : null}
        <Text muted size="xs">Clave de API — fuente actual: {keySourceLabel(read(keyStatus))}</Text>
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

      <Text muted size="xs">
        Fuente: GET /v1/usage · refresh, umbrales de aviso y base URL en Settings → NaN Usage.
      </Text>
    </Stack>
  )
}