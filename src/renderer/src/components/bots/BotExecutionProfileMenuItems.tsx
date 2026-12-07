import { useTranslate } from '@/i18n/use-translate'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
import { callBotRpc } from '@/lib/bot-hosts'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Bot } from '../../../../shared/bot-types'
import type { BotExecutionStarted } from '../../../../shared/bots/bot-execution-profiles'
import { openBotChatTab } from './bot-session-open'
import { botAgentLabel, botErrorMessage } from './bot-presentation'

export function BotExecutionProfileMenuItems({ bot }: { bot: Bot }): React.JSX.Element | null {
  const t = useTranslate()
  const [starting, setStarting] = useState(false)
  if (!bot.executionProfiles?.length) {
    return null
  }
  const start = async (profileId: string): Promise<void> => {
    setStarting(true)
    try {
      const result = await callBotRpc<BotExecutionStarted>(bot, 'bots.execution.start', {
        botId: bot.id,
        profileId
      })
      await openBotChatTab(
        {
          ...result.bot,
          hostId: result.environmentId ? toRuntimeExecutionHostId(result.environmentId) : bot.hostId
        },
        result.sessionId
      )
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      setStarting(false)
    }
  }
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>
        {t('bots.executionProfiles.title', 'Execution profiles')}
      </DropdownMenuLabel>
      {bot.executionProfiles.map((profile) => (
        <DropdownMenuItem
          key={profile.id}
          disabled={starting}
          onSelect={() => void start(profile.id)}
        >
          <span className="min-w-0 flex-1 truncate">{profile.name}</span>
          <span className="text-muted-foreground">{botAgentLabel(profile.agent)}</span>
        </DropdownMenuItem>
      ))}
    </>
  )
}
