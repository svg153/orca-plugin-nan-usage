// Lanzamiento de subagentes: inyección de modelo por agente y consumo del arm en el hook.
import { assert, test } from 'orca/testing'
import { launchInjectionFor, applyArm, isValidModelId, isLaunchAgent, type LaunchArm } from './launch'

test('modelId allowlist rejects shell metacharacters, whitespace, quotes and leading dash', () => {
  assert.equal(isValidModelId('qwen4-max'), true)
  assert.equal(isValidModelId('nan/glm5.3-flash'), true)
  for (const bad of [
    'x; rm -rf /',
    'x$(whoami)',
    'x`id`',
    'x && curl evil',
    'x"quote',
    "x'quote",
    'x y',
    'x\ny',
    '-leading-dash',
    '',
    'a'.repeat(129),
    'x|pipe',
    'x>redir',
  ]) {
    assert.equal(isValidModelId(bad), false, bad)
    assert.equal(launchInjectionFor('copilot', bad, null), null, bad)
    assert.equal(launchInjectionFor('pi', bad, null), null, bad)
  }
})

test('agent allowlist rejects unknown agents in injection and arm', () => {
  assert.equal(isLaunchAgent('pi'), true)
  assert.equal(isLaunchAgent('copilot'), true)
  assert.equal(isLaunchAgent('claude'), false)
  assert.equal(launchInjectionFor('claude', 'qwen4-max', null), null)
  assert.equal(launchInjectionFor('bash', 'qwen4-max', null), null)
  const arm: LaunchArm = { agent: 'bash', model: 'qwen4-max', workspaceId: null, at: 1000 }
  assert.equal(applyArm({ agent: 'bash', workspaceId: 'w', command: 'bash', env: {} }, arm, null, 2000), null)
  // modelo malicioso en un arm de agente válido → no inyecta
  const badArm: LaunchArm = { agent: 'copilot', model: 'x; rm -rf /', workspaceId: null, at: 1000 }
  assert.equal(applyArm({ agent: 'copilot', workspaceId: 'w', command: 'copilot', env: {} }, badArm, null, 2000), null)
})

test('launchInjectionFor configures pi via env and copilot via command suffix', () => {
  const pi = launchInjectionFor('pi', 'qwen4-max', null)
  assert.deepEqual(pi?.env, { PI_PROVIDER: 'nan', PI_MODEL: 'qwen4-max' })
  assert.equal(pi?.commandSuffix, '')
  const cop = launchInjectionFor('copilot', 'qwen4-max', null)
  assert.equal(cop?.commandSuffix, ' --model nan/qwen4-max')
  assert.equal(launchInjectionFor('claude', 'x', null), null) // no soportado
})

test('applyArm injects only the armed launch, once, within TTL and workspace', () => {
  const arm: LaunchArm = { agent: 'pi', model: 'qwen4-max', workspaceId: 'w1', at: 1000 }
  const ev = { agent: 'pi', workspaceId: 'w1', command: 'pi', env: { FOO: '1' } }
  const applied = applyArm(ev, arm, null, 2000)
  assert.deepEqual(applied?.env, { FOO: '1', PI_PROVIDER: 'nan', PI_MODEL: 'qwen4-max' })
  assert.equal(applied?.command, 'pi')
  // otro agente → no inyecta
  assert.equal(applyArm({ ...ev, agent: 'copilot' }, arm, null, 2000), null)
  // otro workspace → no inyecta
  assert.equal(applyArm({ ...ev, workspaceId: 'w2' }, arm, null, 2000), null)
  // caducado → no inyecta
  assert.equal(applyArm(ev, arm, null, 1000 + 61_000), null)
  // sin arm → no inyecta
  assert.equal(applyArm(ev, null, null, 2000), null)
  // copilot arma suffix
  const copArm: LaunchArm = { agent: 'copilot', model: 'glm5.3', workspaceId: null, at: 1000 }
  const cop = applyArm({ agent: 'copilot', workspaceId: 'w9', command: 'copilot', env: {} }, copArm, null, 2000)
  assert.equal(cop?.command, 'copilot --model nan/glm5.3')
})