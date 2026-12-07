import { expect, it } from 'vitest'
import { OrcaRuntimeService } from '../../orca-runtime'
import { RpcDispatcher } from '../dispatcher'
import { BOT_EXECUTION_PROFILE_METHODS } from '../methods/bots-execution-profiles'

it('does not expose owner execution targets or start them to shared bots and agent callers', async () => {
  const dispatcher = new RpcDispatcher({
    runtime: new OrcaRuntimeService(),
    methods: BOT_EXECUTION_PROFILE_METHODS
  })
  for (const method of ['bots.execution.targets', 'bots.execution.start']) {
    const request = {
      id: 'r1',
      authToken: '',
      method,
      params: { botId: 'owner-bot', profileId: 'remote' }
    }
    const shared = await dispatcher.dispatch(request, {
      callerScope: { kind: 'bot-share', botId: 'owner-bot', accountId: 'teammate' },
      pairedDeviceId: 'shared-device',
      clientKind: 'runtime'
    })
    expect(shared.ok).toBe(false)
    expect(JSON.stringify(shared)).toContain('not available')
    const agent = await dispatcher.dispatch(request, { caller: { kind: 'local-cli' } })
    expect(agent.ok).toBe(false)
    expect(JSON.stringify(agent)).toContain('Only the owner')
  }
})
