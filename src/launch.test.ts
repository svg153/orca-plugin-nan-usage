// Lanzamiento de subagentes: inyección de modelo por agente y consumo del arm en el hook.
import { assert, test } from 'orca/testing'
import { launchInjectionFor, applyArm, type LaunchArm } from './launch'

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