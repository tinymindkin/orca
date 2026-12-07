import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { storeState, toastError, requestTerminalPaneRecovery } = vi.hoisted(() => ({
  storeState: {
    deleteStateByWorktreeId: {} as Record<string, unknown>,
    tabsByWorktree: {} as Record<
      string,
      Array<{ id: string; generation?: number; ptyId?: string | null }>
    >,
    terminalLayoutsByTabId: {} as Record<string, { ptyIdsByLeafId?: Record<string, string> }>,
    ptyIdsByTabId: {} as Record<string, string[]>,
    codexRestartNoticeByPtyId: {} as Record<
      string,
      {
        previousAccountLabel: string
        nextAccountLabel: string
        restartRequested?: true
        dismissed?: true
      }
    >,
    clearCodexRestartNotice: vi.fn((ptyId: string) => {
      delete storeState.codexRestartNoticeByPtyId[ptyId]
    }),
    dismissCodexRestartNotices: vi.fn((ptyIds: string[]) => {
      for (const ptyId of ptyIds) {
        const notice = storeState.codexRestartNoticeByPtyId[ptyId]
        if (notice) {
          const { restartRequested: _requested, ...kept } = notice
          storeState.codexRestartNoticeByPtyId[ptyId] = { ...kept, dismissed: true }
        }
      }
    }),
    replaceTerminalLayoutPanePtyId: vi.fn((tabId: string, leafId: string, ptyId: string) => {
      const layout = storeState.terminalLayoutsByTabId[tabId]
      if (layout) {
        layout.ptyIdsByLeafId = { ...layout.ptyIdsByLeafId, [leafId]: ptyId }
      }
    })
  },
  toastError: vi.fn(),
  requestTerminalPaneRecovery: vi.fn()
}))

vi.mock('@/store/index', () => ({ useAppStore: { getState: () => storeState } }))
vi.mock('@/store', () => ({ useAppStore: { getState: () => storeState } }))
vi.mock('sonner', () => ({ toast: { error: toastError } }))
vi.mock('@/hooks/ipc-events/agent-status/agent-status-startup-snapshot', () => ({
  isAgentStatusStartupSnapshotReady: () => true,
  awaitAgentStatusStartupSnapshot: async () => {}
}))
vi.mock('../../render-health/recovery/terminal-pane-recovery', () => ({
  requestTerminalPaneRecovery
}))

import {
  CODEX_WINDOWS_RESTART_KEPT_RUNNING,
  CODEX_WINDOWS_RESTART_UNAVAILABLE,
  windowsCodexRestartRefusalText
} from '@/lib/agent-session/accounts/agent-account-restart-startup'
import { bindStartFreshSpawn } from './fresh-spawn-start'
import { connectIpcPty } from '../../pty-transport/ipc/ipc-pty-connect'
import type { ConnectPanePtySession } from '../connect-pane-pty-session'
import type { PtyTransport } from '../../pty-transport/pty-transport-types'

const WORKTREE_ID = 'repo::/wt'
const TAB_ID = 'tab-1'
const LEAF_ID = '11111111-1111-4111-8111-111111111111'
const OLD_PTY_ID = 'repo::/wt@@old-codex'

function makeSession() {
  const transportOptions = {
    worktreeId: WORKTREE_ID,
    tabId: TAB_ID,
    leafId: LEAF_ID,
    command: 'codex',
    launchAgent: 'codex' as const,
    startupCommandDelivery: 'shell-ready' as const
  }
  let currentCallbacks: Parameters<PtyTransport['connect']>[0]['callbacks'] = {}
  let boundPtyId: string | null = null
  let pendingReplacedPtyId: string | null = OLD_PTY_ID
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: tests pre-stop and post-stop refusal transitions on the session bag.
  const session = {
    pane: { id: 1, leafId: LEAF_ID, terminal: {} },
    cacheKey: `${TAB_ID}:${LEAF_ID}`,
    pendingSpawnKey: `${TAB_ID}:${LEAF_ID}`,
    runtimeEnvironmentId: null,
    tabGeneration: 1,
    terminalRecoveryGeneration: 1,
    terminalRecoveryInstance: { id: 'rec-1' },
    transportStreamGeneration: 1,
    authoritativeReattachGeneration: 0,
    remotePtyIncarnationId: null,
    cols: 80,
    rows: 24,
    disposed: false,
    userRestart: true,
    pendingReplacedPtyId,
    claimPendingReplacedPtyId: () => {
      const id = pendingReplacedPtyId
      pendingReplacedPtyId = null
      session.pendingReplacedPtyId = null
      return id
    },
    paneStartup: { command: 'codex', launchAgent: 'codex' },
    pendingStartupCommand: { command: 'codex' },
    transportOptions,
    waitTeardowns: [] as Array<() => void>,
    deps: {
      worktreeId: WORKTREE_ID,
      tabId: TAB_ID,
      isVisibleRef: { current: true },
      paneTransportsRef: { current: new Map() },
      consumeSuppressedPtyExit: vi.fn(() => true),
      updateTabPtyId: vi.fn(),
      clearTabPtyId: vi.fn(),
      releaseResumeInPlace: vi.fn()
    },
    clearPaneMode2031State: vi.fn(),
    clearHiddenOutputRestoreState: vi.fn(),
    resetFreshSpawnFollowOutput: vi.fn(),
    groundInputModesForNewProcess: vi.fn(),
    prepareFreshShellViewportForSpawn: vi.fn(),
    shouldDeclareHiddenAtSpawn: () => false,
    mergeStartupEnvWithPaneIdentity: (env: Record<string, string>) => env,
    buildColdRestoreAgentResumeStartup: () => null,
    beginReattachLiveDataDeferral: vi.fn(),
    finishReattachLiveDataDeferral: vi.fn(),
    clearRegisteredStartupLaunchConfig: vi.fn(),
    noteBoundProcessIncarnation: vi.fn(),
    settlePaneAttachAttempt: vi.fn(),
    reportError: vi.fn(),
    handleReattachResult: vi.fn(async () => true),
    captureTransportOutputCallbacks: (onError: (msg: string) => void) => {
      session.transportStreamGeneration += 1
      return {
        generation: session.transportStreamGeneration,
        launchContext: {},
        callbacks: {
          onData: () => {},
          onExit: () => {},
          onError,
          onSpawnDeferred: (reason: string) => {
            session.pendingSpawnDeferral = reason
          }
        }
      }
    }
  } as unknown as ConnectPanePtySession & { pendingSpawnDeferral: string | null }

  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: drives the real connectIpcPty implementation with a minimal transport wrapper.
  const transport = {
    connect: (options: Parameters<PtyTransport['connect']>[0]) =>
      connectIpcPty(options, {
        transportOptions: session.transportOptions,
        handlers: {
          registerData: () => {},
          registerExit: () => {},
          unregisterData: () => {},
          unregisterAll: () => {},
          clearAccumulatedState: () => {},
          onData: () => {},
          onExit: () => {}
        },
        isDestroyed: () => session.disposed,
        isExpectedExitCurrent: () => false,
        ownsPtyId: (id) => boundPtyId === id,
        bind: (id) => {
          boundPtyId = id
        },
        isCurrent: (id) => !session.disposed && boundPtyId === id,
        setCallbacks: (callbacks) => {
          currentCallbacks = callbacks
        },
        getCallbacks: () => currentCallbacks
      }),
    getPtyId: () => boundPtyId,
    isConnected: () => boundPtyId !== null
  } as unknown as PtyTransport

  session.transport = transport
  session.deps.paneTransportsRef.current.set(1, transport)
  bindStartFreshSpawn(session)
  return session
}

describe('Windows Codex restart refusal recovery', () => {
  const spawnMock = vi.fn()
  const killMock = vi.fn(async () => undefined)
  const declarePendingPaneSerializer = vi.fn(async () => 1)
  const clearPendingPaneSerializer = vi.fn(async () => undefined)
  const settlePaneSerializer = vi.fn(async () => undefined)

  beforeEach(() => {
    spawnMock.mockReset()
    killMock.mockClear()
    declarePendingPaneSerializer.mockClear()
    clearPendingPaneSerializer.mockClear()
    settlePaneSerializer.mockClear()
    toastError.mockClear()
    requestTerminalPaneRecovery.mockClear()
    storeState.clearCodexRestartNotice.mockClear()
    storeState.dismissCodexRestartNotices.mockClear()
    storeState.replaceTerminalLayoutPanePtyId.mockClear()
    storeState.tabsByWorktree = {
      [WORKTREE_ID]: [{ id: TAB_ID, generation: 1, ptyId: null }]
    }
    storeState.terminalLayoutsByTabId = {
      [TAB_ID]: { ptyIdsByLeafId: {} }
    }
    storeState.codexRestartNoticeByPtyId = {
      [OLD_PTY_ID]: {
        previousAccountLabel: 'Account A',
        nextAccountLabel: 'Account B',
        restartRequested: true
      }
    }
    vi.stubGlobal('window', {
      api: {
        pty: {
          spawn: spawnMock,
          kill: killMock,
          declarePendingPaneSerializer,
          clearPendingPaneSerializer,
          settlePaneSerializer
        }
      }
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reattaches the kept PTY on a pre-stop refusal without showing Terminal error', async () => {
    spawnMock
      .mockRejectedValueOnce(new Error(CODEX_WINDOWS_RESTART_KEPT_RUNNING))
      .mockResolvedValueOnce({ id: OLD_PTY_ID, isReattach: true })

    const session = makeSession()
    await session.startFreshSpawn()
    await vi.waitFor(() => {
      expect(session.handleReattachResult).toHaveBeenCalledTimes(1)
    })

    expect(spawnMock).toHaveBeenCalledTimes(2)
    expect(spawnMock.mock.calls[0]?.[0]).toMatchObject({
      replacesPtyId: OLD_PTY_ID,
      command: 'codex',
      launchAgent: 'codex'
    })
    expect(spawnMock.mock.calls[1]?.[0]).toMatchObject({
      sessionId: OLD_PTY_ID,
      command: undefined,
      launchAgent: undefined
    })
    expect(spawnMock.mock.calls[1]?.[0]?.replacesPtyId).toBeUndefined()
    expect(session.reportError).not.toHaveBeenCalled()
    expect(session.deps.consumeSuppressedPtyExit).toHaveBeenCalledWith(OLD_PTY_ID)
    expect(storeState.codexRestartNoticeByPtyId[OLD_PTY_ID]?.dismissed).toBe(true)
    expect(toastError).toHaveBeenCalledWith(windowsCodexRestartRefusalText(), {
      id: 'codex-restart-shared-windows-history'
    })
    expect(killMock).not.toHaveBeenCalled()
    expect(requestTerminalPaneRecovery).not.toHaveBeenCalled()
  })

  it('rebinds a parked tab or kills a closed tab PTY if unmounted during a pre-stop refusal', async () => {
    let rejectParked!: (error: Error) => void
    spawnMock.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectParked = reject
        })
    )
    const parkedSession = makeSession()
    const parkedAttempt = parkedSession.startFreshSpawn()
    parkedSession.disposed = true
    rejectParked(new Error(CODEX_WINDOWS_RESTART_KEPT_RUNNING))
    await expect(parkedAttempt).resolves.toBe(OLD_PTY_ID)
    expect(parkedSession.deps.updateTabPtyId).toHaveBeenCalledWith(TAB_ID, OLD_PTY_ID)
    expect(storeState.terminalLayoutsByTabId[TAB_ID]?.ptyIdsByLeafId?.[LEAF_ID]).toBe(OLD_PTY_ID)
    expect(killMock).not.toHaveBeenCalled()

    storeState.tabsByWorktree[WORKTREE_ID] = []
    let rejectClosed!: (error: Error) => void
    spawnMock.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectClosed = reject
        })
    )
    const closedSession = makeSession()
    const closedAttempt = closedSession.startFreshSpawn()
    closedSession.disposed = true
    rejectClosed(new Error(CODEX_WINDOWS_RESTART_KEPT_RUNNING))
    await expect(closedAttempt).resolves.toBeNull()
    await vi.waitFor(() => {
      expect(killMock).toHaveBeenCalledWith(OLD_PTY_ID, { replaced: true })
    })
    expect(storeState.codexRestartNoticeByPtyId[OLD_PTY_ID]).toBeUndefined()
  })

  it('keeps post-stop refusals on the pane error path without reattaching or remounting', async () => {
    spawnMock.mockRejectedValueOnce(new Error(CODEX_WINDOWS_RESTART_UNAVAILABLE))

    const session = makeSession()
    await expect(session.startFreshSpawn()).resolves.toBeNull()
    await Promise.resolve()

    expect(spawnMock).toHaveBeenCalledTimes(1)
    expect(session.reportError).toHaveBeenCalledWith(windowsCodexRestartRefusalText())
    expect(session.settlePaneAttachAttempt).toHaveBeenCalledWith('failed')
    expect(session.handleReattachResult).not.toHaveBeenCalled()
    expect(storeState.codexRestartNoticeByPtyId[OLD_PTY_ID]).toBeUndefined()
    expect(requestTerminalPaneRecovery).not.toHaveBeenCalled()
  })
})
