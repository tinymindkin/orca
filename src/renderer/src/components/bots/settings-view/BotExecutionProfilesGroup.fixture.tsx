import { useState } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { Bot } from '../../../../../shared/bot-types'
import { BotExecutionProfilesGroup } from './BotExecutionProfilesGroup'

const initial: Bot = {
  id: 'builder',
  name: 'Builder',
  hostId: 'local',
  folder: 'builder',
  folderWorkspaceId: 'builder-home',
  agent: 'claude',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: null,
  createdAt: 0,
  updatedAt: 0,
  executionProfiles: [
    { id: 'local', name: 'Mac · Claude', agent: 'claude', target: { kind: 'home' } },
    {
      id: 'remote',
      name: 'Linux · Codex',
      agent: 'codex',
      target: { kind: 'paired', environmentId: 'linux', botId: 'executor' }
    }
  ]
}

function Example(): React.JSX.Element {
  const [bot, setBot] = useState(initial)
  return (
    <BotExecutionProfilesGroup
      bot={bot}
      update={async (updates) => {
        const next = { ...bot, executionProfiles: updates.executionProfiles }
        setBot(next)
        return next
      }}
    />
  )
}

function profileFixture(width: number) {
  return defineFixture({
    width,
    setup: () => {
      const runtime = window.api.runtime
      Reflect.set(window.api, 'runtime', {
        ...runtime,
        call: async (request: { method: string; params: Record<string, unknown> }) =>
          request.method === 'bots.execution.targets'
            ? {
                ok: true,
                result: {
                  computers: [{ environmentId: 'linux', name: 'Linux server' }],
                  bots: [
                    request.params.environmentId
                      ? { id: 'executor', name: 'Executor', folderWorkspaceId: 'remote-home' }
                      : initial
                  ],
                  agents: ['claude', 'codex']
                }
              }
            : runtime.call(request)
      })
    },
    render: () => (
      <div className="bg-background p-4">
        <Example />
      </div>
    )
  })
}

export const narrow = profileFixture(380)
export const wide = profileFixture(720)
