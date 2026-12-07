import { useTranslate } from '@/i18n/use-translate'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { useContext, useEffect, useState } from 'react'
import { Laptop } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { callBotRpc } from '@/lib/bot-hosts'
import type { Bot, BotAgent } from '../../../../../shared/bot-types'
import type { BotUpdateParams } from '../../../../../shared/rpc-contract/bots-params'
import type { BotExecutionTargets } from '../../../../../shared/bots/bot-execution-profiles'
import { botAgentLabel, botErrorMessage } from '../bot-presentation'
import { SettingsControlsOffContext, SettingsInsetGroup, SettingsInsetRow } from './BotSettingsRows'

export function BotExecutionProfilesGroup({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  const off = useContext(SettingsControlsOffContext)
  const [environment, setEnvironment] = useState('home')
  const [targets, setTargets] = useState<BotExecutionTargets | null>(null)
  const [targetBot, setTargetBot] = useState('')
  const [agent, setAgent] = useState<BotAgent | ''>('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const { id, hostId } = bot
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setTargetBot('')
    setAgent('')
    void callBotRpc<BotExecutionTargets>({ hostId }, 'bots.execution.targets', {
      botId: id,
      ...(environment === 'home' ? {} : { environmentId: environment })
    })
      .then((result) => {
        if (!active) {
          return
        }
        setTargets(result)
        setTargetBot(result.bots[0]?.id ?? '')
        setAgent(result.agents[0] ?? '')
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(botErrorMessage(cause))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [id, hostId, environment])
  const profiles = bot.executionProfiles ?? []
  const save = async (next: NonNullable<Bot['executionProfiles']>): Promise<void> => {
    setSaving(true)
    setError('')
    try {
      const saved = await update({ executionProfiles: next })
      if (saved) {
        setName('')
      } else {
        setError(t('bots.executionProfiles.saveFailed', 'Execution profiles could not be saved.'))
      }
    } catch (cause) {
      setError(botErrorMessage(cause))
    } finally {
      setSaving(false)
    }
  }
  const disabled = off || saving
  return (
    <SettingsInsetGroup title={t('bots.executionProfiles.title', 'Execution profiles')}>
      <SettingsInsetRow
        icon={<Laptop />}
        title={t('bots.executionProfiles.intro', 'Choose where new chats run')}
        detail={t(
          'bots.executionProfiles.boundary',
          'Paired computers need Orca and a destination bot. Remote chats use that bot’s own skills, memory and permissions; these are not synchronized yet.'
        )}
        wrapDetail
      />
      {profiles.map((profile) => (
        <SettingsInsetRow
          key={profile.id}
          title={profile.name}
          detail={`${botAgentLabel(profile.agent)} · ${profile.target.kind === 'home' ? t('bots.executionProfiles.home', 'Bot’s computer') : profile.target.environmentId}`}
          end={
            <Button
              variant="ghost"
              disabled={disabled}
              onClick={() =>
                void save(profiles.filter(({ id: profileId }) => profileId !== profile.id))
              }
            >
              {t('bots.executionProfiles.remove', 'Remove')}
            </Button>
          }
        />
      ))}
      <SettingsInsetRow
        title={t('bots.executionProfiles.computer', 'Computer')}
        end={
          <Select value={environment} disabled={disabled} onValueChange={setEnvironment}>
            <SelectTrigger
              className="w-48"
              aria-label={t('bots.executionProfiles.computerLabel', 'Execution computer')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="home">
                {t('bots.executionProfiles.home', 'Bot’s computer')}
              </SelectItem>
              {targets?.computers.map((computer) => (
                <SelectItem key={computer.environmentId} value={computer.environmentId}>
                  {computer.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {environment !== 'home' ? (
        <SettingsInsetRow
          title={t('bots.executionProfiles.destination', 'Destination bot')}
          end={
            <Select value={targetBot} disabled={disabled || loading} onValueChange={setTargetBot}>
              <SelectTrigger
                className="w-48"
                aria-label={t('bots.executionProfiles.destination', 'Destination bot')}
              >
                <SelectValue placeholder={t('bots.executionProfiles.selectBot', 'Select bot')} />
              </SelectTrigger>
              <SelectContent>
                {targets?.bots.map((entry) => (
                  <SelectItem key={entry.id} value={entry.id}>
                    {entry.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      ) : null}
      <SettingsInsetRow
        title={t('bots.executionProfiles.agent', 'Coding agent')}
        end={
          <Select
            value={agent}
            disabled={disabled || loading}
            onValueChange={(value) =>
              setAgent(targets?.agents.find((entry) => entry === value) ?? '')
            }
          >
            <SelectTrigger
              className="w-48"
              aria-label={t('bots.executionProfiles.agent', 'Coding agent')}
            >
              <SelectValue placeholder={t('bots.executionProfiles.selectAgent', 'Select agent')} />
            </SelectTrigger>
            <SelectContent>
              {targets?.agents.map((entry) => (
                <SelectItem key={entry} value={entry}>
                  {botAgentLabel(entry)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <SettingsInsetRow
        title={t('bots.executionProfiles.name', 'Profile name')}
        end={
          <Input
            className="w-48"
            aria-label={t('bots.executionProfiles.name', 'Profile name')}
            value={name}
            maxLength={100}
            disabled={disabled}
            onChange={(event) => setName(event.target.value)}
          />
        }
      />
      <SettingsInsetRow
        title={
          loading
            ? t('bots.executionProfiles.loading', 'Checking computer…')
            : t('bots.executionProfiles.addTitle', 'Add execution profile')
        }
        detail={error || undefined}
        wrapDetail
        end={
          <Button
            variant="secondary"
            disabled={
              disabled || loading || !name.trim() || !agent || !targetBot || profiles.length >= 32
            }
            onClick={() => {
              if (!agent) {
                return
              }
              void save([
                ...profiles,
                {
                  id: createNonSecureContextUuid(),
                  name: name.trim(),
                  agent,
                  target:
                    environment === 'home'
                      ? { kind: 'home' }
                      : { kind: 'paired', environmentId: environment, botId: targetBot }
                }
              ])
            }}
          >
            {t('bots.executionProfiles.add', 'Add')}
          </Button>
        }
      />
    </SettingsInsetGroup>
  )
}
