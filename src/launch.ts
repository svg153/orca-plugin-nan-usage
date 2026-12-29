// Launching subagents pre-configured with the model recommended for a use case.
//
// Orca doesn't allow defining new harnesses from a plugin (agentHarnesses reserved), but
// `agent.launch` starts an existing agent's CLI and the `agent.launch.before` hook can
// modify that launch's `command`/`env`. Here we arm a model and inject its config.
//
// Per-agent support (honest): only those we know how to configure against NaN's openai-compat
// API. The rest launch without injection (user picks the model in their own config).

export type LaunchAgent = 'pi' | 'copilot'

export const LAUNCH_AGENTS: LaunchAgent[] = ['pi', 'copilot']

/** Strict model-id allowlist: ids can come from provisional rows of the remote
 *  `/v1/usage` (incl. custom baseUrl), so they are NEVER interpolated into a command
 *  unvalidated. Rejects whitespace, quotes, shell metacharacters and leading '-'. */
export const MODEL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/

export function isValidModelId(id: string): boolean {
  return typeof id === 'string' && MODEL_ID_RE.test(id)
}

export function isLaunchAgent(agent: string): agent is LaunchAgent {
  return (LAUNCH_AGENTS as string[]).includes(agent)
}

export type LaunchInjection = { env: Record<string, string>; commandSuffix: string }

/** Model config for a given agent against NaN (openai-compat).
 *  Rejects unsupported agents and modelIds outside the allowlist (injects nothing). */
export function launchInjectionFor(
  agent: string,
  modelId: string,
  _apiKey: string | null,
): LaunchInjection | null {
  if (!isLaunchAgent(agent)) return null
  if (!isValidModelId(modelId)) return null
  if (agent === 'pi') {
    // pi-nan-provider: provider nan + unprefixed model id.
    return { env: { PI_PROVIDER: 'nan', PI_MODEL: modelId }, commandSuffix: '' }
  }
  if (agent === 'copilot') {
    // Copilot CLI BYOK: the id carries the nan provider prefix.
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

/** Decide whether this launch is the armed one and, if so, the `next` payload with env/command.
 *  Consumed once (caller clears the arm). Expires after 60 s so it never hijacks
 *  later launches unrelated to the recommendation. */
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