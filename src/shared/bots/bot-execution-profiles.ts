import * as z from 'zod'
import { BOT_AGENTS } from '../bot-types'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const BotExecutionProfileSchema = lazyZodSchema(() =>
  z
    .object({
      id: z.string().min(1).max(128),
      name: z.string().trim().min(1).max(100),
      agent: z.enum(BOT_AGENTS),
      target: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('home') }).strict(),
        z
          .object({
            kind: z.literal('paired'),
            environmentId: z.string().min(1).max(256),
            botId: z.string().min(1).max(128)
          })
          .strict()
      ])
    })
    .strict()
)

export const BotExecutionProfilesSchema = lazyZodSchema(() =>
  z
    .array(BotExecutionProfileSchema)
    .max(32)
    .refine(
      (profiles) => new Set(profiles.map(({ id }) => id)).size === profiles.length,
      'Execution profile IDs must be unique'
    )
)

export type BotExecutionProfile = z.infer<typeof BotExecutionProfileSchema>

export const BotExecutionTargetParams = lazyZodSchema(() =>
  z.object({
    botId: z.string().min(1),
    environmentId: z.string().min(1).optional()
  })
)

export const BotExecutionStartParams = lazyZodSchema(() =>
  z.object({
    botId: z.string().min(1),
    profileId: z.string().min(1)
  })
)

export const BotExecutionTargetBotSchema = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    name: z.string(),
    folderWorkspaceId: z.string().min(1)
  })
)

export type BotExecutionTargets = {
  computers: { environmentId: string; name: string }[]
  bots: z.infer<typeof BotExecutionTargetBotSchema>[]
  agents: (typeof BOT_AGENTS)[number][]
}

export type BotExecutionStarted = {
  sessionId: string
  environmentId: string | null
  bot: z.infer<typeof BotExecutionTargetBotSchema>
}

export function requireBotExecutionProfile(
  profiles: readonly BotExecutionProfile[] | undefined,
  id: string
): BotExecutionProfile {
  const profile = profiles?.find((entry) => entry.id === id)
  if (!profile) {
    throw new Error('Execution profile no longer exists. Choose another profile.')
  }
  return profile
}
