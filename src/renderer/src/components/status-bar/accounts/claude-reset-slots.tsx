import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { ClaudeResetGrantKind } from '../../../../../shared/agent-usage/rate-limits/claude-reset-grants'
import type { ProviderRateLimits } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { ProviderAccountsSnapshot } from '@/runtime/provider-accounts/observations/runtime-provider-accounts-client'
import {
  CodexResetActionButton,
  CodexResetConfirmation,
  CodexResetCredits
} from './CodexResetCredits'
import {
  claudeResetKindTitle,
  formatClaudeResetAvailableLabel,
  formatClaudeResetConfirmDescription,
  formatClaudeResetOptionDetail,
  formatClaudeResetTooltip
} from './claude-reset-copy'
import { useClaudeResetAction } from './use-claude-reset-action'
import { canOfferReset } from '../usage/usage-row-actions'

export function useClaudeResetSlots({
  claude,
  hostEnvironmentId,
  hostSnapshot,
  hostLabel,
  menuOpen,
  asSubmenu,
  disabled,
  isWsl,
  needsSignIn,
  activeAccountLabel,
  resolveHostAccountLabel
}: {
  claude: ProviderRateLimits | null
  hostEnvironmentId: string | null
  hostSnapshot: ProviderAccountsSnapshot | null
  hostLabel?: string
  menuOpen: boolean
  asSubmenu: boolean
  disabled: boolean
  isWsl: boolean
  needsSignIn: boolean
  activeAccountLabel?: string
  resolveHostAccountLabel: (accountId: string | null) => string | undefined
}) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const isHostResetEligible = !disabled && !isWsl && !needsSignIn
  const mayOfferRowReset =
    asSubmenu &&
    claude !== null &&
    canOfferReset(claude, {
      canRedeemReset: isHostResetEligible && (claude.rateLimitResetCredits?.availableCount ?? 0) > 0
    })
  const reset = useClaudeResetAction(
    claude,
    hostEnvironmentId,
    hostSnapshot,
    menuOpen || mayOfferRowReset,
    isHostResetEligible
  )
  if (disabled || !claude) {
    return { rowAction: null, dialog: undefined, panelFooter: undefined }
  }
  const tooltip =
    reset.resetCreditCount !== null
      ? formatClaudeResetTooltip(reset.offers, reset.resetCreditCount, reset.resetFailed, t)
      : undefined
  const rowAction =
    reset.resetCreditCount !== null &&
    (reset.isRedeemingReset || canOfferReset(claude, { canRedeemReset: reset.canRedeemReset })) ? (
      <CodexResetActionButton
        resetCreditCount={reset.resetCreditCount}
        isRedeemingReset={reset.isRedeemingReset}
        resetFailed={reset.resetFailed}
        disabled={reset.resetBlocked}
        onReset={reset.handleResetMenuSelect}
        tooltip={tooltip}
        stopRowEvents
      />
    ) : null
  const confirmAccountLabel = hostLabel
    ? resolveHostAccountLabel(reset.confirmedAccountId)
    : activeAccountLabel
  const confirmOptions =
    reset.offers.length > 1
      ? reset.offers.map((offer) => ({
          value: offer.kind,
          label: claudeResetKindTitle(offer.kind, t),
          detail: formatClaudeResetOptionDetail(offer, intlLocale, t)
        }))
      : undefined
  const dialog = reset.selectedOffer ? (
    <CodexResetConfirmation
      open={reset.resetConfirmOpen}
      onOpenChange={reset.setResetConfirmOpen}
      skipFutureResetConfirm={reset.skipFutureResetConfirm}
      onSkipChange={reset.setSkipFutureResetConfirm}
      isRedeemingReset={reset.isRedeemingReset}
      onConfirm={reset.handleConfirmReset}
      title={t('auto.components.status.bar.StatusBar.resetClaudeLimitTitle', 'Reset Claude limit?')}
      description={formatClaudeResetConfirmDescription({
        offer: reset.selectedOffer,
        singleKind: reset.offers.length === 1,
        accountLabel: confirmAccountLabel,
        hostLabel,
        t
      })}
      options={confirmOptions}
      selectedOption={reset.selectedOffer.kind}
      onOptionChange={(value) => {
        const picked = reset.offers.find((o) => o.kind === value)
        if (picked) {
          reset.setSelectedKind(picked.kind satisfies ClaudeResetGrantKind)
        }
      }}
      showSkipConfirm={reset.offers.length === 1}
    />
  ) : undefined
  const panelFooter =
    !needsSignIn && reset.resetCreditCount !== null && reset.resetCreditCount > 0 ? (
      <CodexResetCredits
        unsupportedRuntime={isWsl ? 'wsl' : undefined}
        resetCreditCount={reset.resetCreditCount}
        resetCreditExpiry={reset.resetCreditExpiry}
        availableLabel={formatClaudeResetAvailableLabel(reset.resetCreditCount, t)}
        actionTooltip={tooltip}
        canRedeemReset={reset.canRedeemReset || reset.isRedeemingReset}
        isRedeemingReset={reset.isRedeemingReset}
        resetFailed={reset.resetFailed}
        disabled={reset.resetBlocked}
        onReset={reset.handleResetMenuSelect}
        renderAction={(action) => (
          <DropdownMenuItem
            asChild
            disabled={reset.isRedeemingReset}
            onSelect={(e) => e.preventDefault()}
          >
            {action}
          </DropdownMenuItem>
        )}
      />
    ) : undefined
  return { rowAction, dialog, panelFooter }
}
