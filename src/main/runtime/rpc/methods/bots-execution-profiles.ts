import * as z from 'zod'
import {
  BotExecutionStartParams,
  BotExecutionTargetParams,
  BotExecutionTargetBotSchema,
  requireBotExecutionProfile,
  type BotExecutionStarted,
  type BotExecutionTargets
} from '../../../../shared/bots/bot-execution-profiles'
import { BOT_AGENTS } from '../../../../shared/bot-types'
import { OWNER_ACTS_FOR } from '../../../../shared/bots/bot-acts-for'
import { botOnAgent, startBotSession } from '../../../bots/bot-chat-session'
import { defineMethod } from '../core'
import { ownerOnly } from './bots-caller-gates'
import { hostBotAgentChoices, hostOffersNewChatAgent } from './bots-agent-choices'
import type { OrcaRuntimeService } from '../../orca-runtime'

async function pairedTarget(runtime: OrcaRuntimeService, environmentId: string) {
  const computers = await runtime.listOrchestrationWorkerServers()
  if (!computers.some((computer) => computer.environmentId === environmentId)) {
    throw new Error('Execution computer is not paired with this bot’s host.')
  }
  const server = await runtime.resolveOrchestrationWorkerServer(environmentId)
  if (server.sharedHost) {
    throw new Error('Execution profiles require an owner-paired computer.')
  }
  const result = await runtime.callOrchestrationWorkerServer(environmentId, 'bots.list', {}, 10_000)
  return z.object({ bots: z.array(BotExecutionTargetBotSchema) }).parse(result).bots
}

async function pairedAgents(runtime: OrcaRuntimeService, environmentId: string) {
  const result = await runtime.callOrchestrationWorkerServer(
    environmentId,
    'bots.agentChoices',
    {},
    15_000
  )
  const choices = z
    .object({
      newChatAgents: z.array(
        z.object({ agent: z.enum(BOT_AGENTS), unavailable: z.string().optional() })
      )
    })
    .parse(result)
  return choices.newChatAgents.filter((entry) => !entry.unavailable).map(({ agent }) => agent)
}

export const BOT_EXECUTION_PROFILE_METHODS = [
  defineMethod({
    name: 'bots.execution.targets',
    permission: 'workspace',
    share: 'not-shared',
    params: BotExecutionTargetParams,
    handler: async ({ botId, environmentId }, context): Promise<BotExecutionTargets> => {
      ownerOnly(context, 'Only the owner can choose execution computers.')
      const { runtime } = context
      runtime.bots.assertEnabled()
      const bot = runtime.bots.list().find((entry) => entry.id === botId)
      if (!bot) {
        throw new Error('bot_not_found')
      }
      const computers = [...(await runtime.listOrchestrationWorkerServers())]
      if (!environmentId) {
        const choices = await hostBotAgentChoices(runtime)
        return {
          computers,
          bots: [bot],
          agents: choices.newChatAgents
            .filter((entry) => !entry.unavailable)
            .map(({ agent }) => agent)
        }
      }
      const bots = await pairedTarget(runtime, environmentId)
      return { computers, bots, agents: await pairedAgents(runtime, environmentId) }
    }
  }),
  defineMethod({
    name: 'bots.execution.start',
    permission: 'workspace',
    share: 'not-shared',
    params: BotExecutionStartParams,
    handler: async ({ botId, profileId }, context): Promise<BotExecutionStarted> => {
      ownerOnly(context, 'Only the owner can start an execution profile.')
      const { runtime } = context
      runtime.bots.assertEnabled()
      const bot = runtime.bots.list().find((entry) => entry.id === botId)
      if (!bot) {
        throw new Error('bot_not_found')
      }
      const profile = requireBotExecutionProfile(bot.executionProfiles, profileId)
      if (profile.target.kind === 'home') {
        if (!(await hostOffersNewChatAgent(runtime, profile.agent))) {
          throw new Error('The selected coding agent is unavailable on this computer.')
        }
        const sessionId = await startBotSession(runtime, botOnAgent(bot, profile.agent), {
          actsFor: { actsFor: [...OWNER_ACTS_FOR] }
        })
        return { sessionId, environmentId: null, bot: BotExecutionTargetBotSchema.parse(bot) }
      }
      const { environmentId, botId: targetBotId } = profile.target
      const bots = await pairedTarget(runtime, environmentId)
      const targetBot = bots.find((entry) => entry.id === targetBotId)
      if (!targetBot) {
        throw new Error('The execution bot no longer exists on the selected computer.')
      }
      if (!(await pairedAgents(runtime, environmentId)).includes(profile.agent)) {
        throw new Error('The selected coding agent is unavailable on the execution computer.')
      }
      // Only the destination's ordinary start is called: profiles cannot recursively route a launch.
      const result = await runtime.callOrchestrationWorkerServer(
        environmentId,
        'bots.session.start',
        { botId: targetBotId, agent: profile.agent },
        30_000
      )
      const { sessionId } = z.object({ sessionId: z.string().min(1) }).parse(result)
      return { sessionId, environmentId, bot: targetBot }
    }
  })
]
