import { BotSchema } from './bot-record-schemas'
import { applyBotUpdates } from '../rpc-contract/bots-params'
import { describe, expect, it } from 'vitest'
import { BotExecutionProfilesSchema, requireBotExecutionProfile } from './bot-execution-profiles'

const home = { id: 'mac-claude', name: 'Mac Claude', agent: 'claude', target: { kind: 'home' } }
const remote = {
  id: 'linux-codex',
  name: 'Linux Codex',
  agent: 'codex',
  target: { kind: 'paired', environmentId: 'linux', botId: 'executor' }
}

describe('saved execution profile identity', () => {
  it('round trips distinct targets and never falls back after a profile is removed', () => {
    const profiles = BotExecutionProfilesSchema.parse(JSON.parse(JSON.stringify([home, remote])))
    expect(requireBotExecutionProfile(profiles, 'linux-codex')).toEqual(remote)
    expect(() => requireBotExecutionProfile([profiles[0]], 'linux-codex')).toThrow(
      'no longer exists'
    )
    expect(BotExecutionProfilesSchema.safeParse([home, { ...remote, id: home.id }]).success).toBe(
      false
    )
    expect(
      BotExecutionProfilesSchema.safeParse([
        { ...remote, target: { kind: 'paired', environmentId: 'linux' } }
      ]).success
    ).toBe(false)
    expect(
      BotExecutionProfilesSchema.safeParse([
        { ...home, target: { kind: 'home', environmentId: 'linux' } }
      ]).success
    ).toBe(false)
  })
})

it('keeps profiles through a persisted bot update without changing the legacy default', () => {
  const bot = BotSchema.parse({
    id: 'builder',
    name: 'Builder',
    hostId: 'local',
    folder: 'builder',
    folderWorkspaceId: 'home',
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    createdAt: 0,
    updatedAt: 0
  })
  const saved = BotSchema.parse(
    JSON.parse(
      JSON.stringify(
        applyBotUpdates(bot, {
          executionProfiles: BotExecutionProfilesSchema.parse([home, remote])
        })
      )
    )
  )
  const recovered = BotSchema.parse({ ...saved, executionProfiles: [{ id: 'unknown-format' }] })
  expect(recovered.id).toBe('builder')
  expect(() => requireBotExecutionProfile(recovered.executionProfiles, 'unknown-format')).toThrow(
    'no longer exists'
  )
  expect(saved.agent).toBe('claude')
  expect(saved.folderWorkspaceId).toBe('home')
  expect(saved.executionProfiles).toEqual([home, remote])
  expect(applyBotUpdates(saved, { executionProfiles: [] }).executionProfiles).toEqual([])
})
