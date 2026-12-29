// Lanzamiento de subagentes ya configurados con el modelo recomendado para una casuística.
//
// Orca no deja definir harnesses nuevos desde un plugin (agentHarnesses reservado), pero
// `agent.launch` arranca el CLI de un agente existente y el hook `agent.launch.before` puede
// modificar `command`/`env` de ese lanzamiento. Aquí se arma un modelo y se inyecta su config.
//
// Soporte por agente ( honesto ): solo los que sabemos configurar contra la API openai-compat
// de NaN. El resto se lanza sin inyección (el usuario elige modelo en su propio config).

export type LaunchAgent = 'pi' | 'copilot'

export const LAUNCH_AGENTS: LaunchAgent[] = ['pi', 'copilot']

export type LaunchInjection = { env: Record<string, string>; commandSuffix: string }

/** Config de modelo para un agente concreto contra NaN (openai-compat). */
export function launchInjectionFor(
  agent: string,
  modelId: string,
  apiKey: string | null,
): LaunchInjection | null {
  if (agent === 'pi') {
    // pi-nan-provider: provider nan + id de modelo sin prefijo.
    return { env: { PI_PROVIDER: 'nan', PI_MODEL: modelId }, commandSuffix: '' }
  }
  if (agent === 'copilot') {
    // Copilot CLI BYOK: el id lleva el prefijo del provider nan.
    return { env: {}, commandSuffix: ` --model nan/${modelId}` }
  }
  return null
}

export type LaunchArm = { agent: string; model: string; workspaceId: string | null; at: number }

export type LaunchHookEvent = {
  agent: string
  workspaceId: string | null
  command: string
  env: Record<string, string>
}

/** Decide si este lanzamiento es el armado y, si lo es, el payload `next` con env/command.
 *  Se consume una sola vez (el caller borra el arm). Caduca a los 60 s para no secuestrar
 *  lanzamientos posteriores ajenos a la recomendación. */
export function applyArm(
  event: LaunchHookEvent,
  arm: LaunchArm | null,
  apiKey: string | null,
  now: number = Date.now(),
): { env: Record<string, string>; command: string } | null {
  if (!arm) return null
  if (now - arm.at > 60_000) return null
  if (arm.agent !== event.agent) return null
  if (arm.workspaceId !== null && event.workspaceId !== null && arm.workspaceId !== event.workspaceId) return null
  const inj = launchInjectionFor(arm.agent, arm.model, apiKey)
  if (!inj) return null
  return { env: { ...event.env, ...inj.env }, command: event.command + inj.commandSuffix }
}