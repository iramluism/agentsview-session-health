import type { OrcaWorkerApi } from 'orca/worker'
import {
  checkAgentsViewAvailability,
  fetchDailyHealthSummary,
  fetchSessionDetail,
  fetchWorkspaceSessions,
  openExternalUrl
} from './agentsview'
import { gradeTone } from './grades'
import type { AgentsViewStatus, HealthSnapshot, HealthViewMode } from './protocol'
import { AGENTSVIEW_INSTALL_URL } from './protocol'

const SNAPSHOT_KEY = 'health.snapshot'
const VIEW_MODE_KEY = 'health.viewMode'
const POLL_HANDLE = Symbol('poll')

async function readViewMode(orca: OrcaWorkerApi): Promise<HealthViewMode> {
  const stored = await orca.storage.get(VIEW_MODE_KEY)
  return stored === 'full' ? 'full' : 'summary'
}

async function setViewMode(orca: OrcaWorkerApi, mode: HealthViewMode): Promise<HealthViewMode> {
  await orca.storage.set(VIEW_MODE_KEY, mode)
  orca.panels.post('health.viewMode', { mode })
  return mode
}

function emptyAgentsViewStatus(): AgentsViewStatus {
  return {
    installed: false,
    version: null,
    daemonRunning: false,
    daemonUrl: null,
    installDocUrl: AGENTSVIEW_INSTALL_URL,
    message: null,
    checkedAt: 0
  }
}

let latest: HealthSnapshot = {
  refreshedAt: 0,
  workspacePath: null,
  workspaceName: null,
  daily: null,
  primary: null,
  sessions: [],
  agentsView: emptyAgentsViewStatus(),
  error: null
}

async function publishSnapshot(orca: OrcaWorkerApi, snapshot: HealthSnapshot): Promise<HealthSnapshot> {
  latest = snapshot
  await orca.storage.set(SNAPSHOT_KEY, snapshot)
  orca.panels.post('health.updated', snapshot)
  await updateStatusBar(orca, snapshot)
  return snapshot
}

async function readNumberSetting(
  orca: OrcaWorkerApi,
  key: string,
  fallback: number
): Promise<number> {
  const settings = await orca.settings.get()
  const value = settings[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

async function focusedWorkspace(
  orca: OrcaWorkerApi
): Promise<{ path: string | null; name: string | null }> {
  const context = await orca.host.call('workspace.readContext')
  if (!context?.workspaceId) {
    return { path: null, name: context?.displayName ?? null }
  }
  const listing = await orca.host.call('workspace.list')
  const match = listing.workspaces.find((workspace) => workspace.id === context.workspaceId)
  return {
    path: match?.path ?? null,
    name: match?.name ?? context.displayName ?? null
  }
}

async function updateStatusBar(orca: OrcaWorkerApi, snapshot: HealthSnapshot): Promise<void> {
  const label = 'Health avg today'
  if (!snapshot.agentsView.installed) {
    await orca.host.call('statusBar.update', {
      id: 'health',
      text: `${label} —`,
      tone: 'warning',
      tooltip: `${label} —`,
      visible: true
    })
    return
  }

  const daily = snapshot.daily
  const hasDailyScore = daily !== null && daily.averageScore !== null
  const grade = hasDailyScore ? daily.averageGrade : '—'
  const tone = hasDailyScore
    ? gradeTone(daily.averageGrade)
    : snapshot.agentsView.daemonRunning
      ? 'neutral'
      : 'warning'
  const text = `${label} ${grade}`

  await orca.host.call('statusBar.update', {
    id: 'health',
    text,
    tone,
    tooltip: text,
    visible: true
  })
}

async function buildSnapshot(orca: OrcaWorkerApi): Promise<HealthSnapshot> {
  const agentsView = await checkAgentsViewAvailability()
  const sinceDays = await readNumberSetting(orca, 'sessionWindowDays', 7)
  const workspace = await focusedWorkspace(orca)

  if (!agentsView.installed) {
    return publishSnapshot(orca, {
      refreshedAt: Date.now(),
      workspacePath: workspace.path,
      workspaceName: workspace.name,
      daily: null,
      primary: null,
      sessions: [],
      agentsView,
      error: agentsView.message
    })
  }

  const dailyResult = await fetchDailyHealthSummary()

  if (!workspace.path) {
    return publishSnapshot(orca, {
      refreshedAt: Date.now(),
      workspacePath: null,
      workspaceName: workspace.name,
      daily: dailyResult.daily,
      primary: null,
      sessions: [],
      agentsView,
      error:
        dailyResult.error ??
        (workspace.name ? 'Could not resolve the focused workspace path.' : 'No focused workspace.')
    })
  }

  const result = await fetchWorkspaceSessions({
    workspacePath: workspace.path,
    sinceDays
  })

  return publishSnapshot(orca, {
    refreshedAt: Date.now(),
    workspacePath: workspace.path,
    workspaceName: workspace.name,
    daily: dailyResult.daily,
    primary: result.sessions[0] ?? null,
    sessions: result.sessions,
    agentsView,
    error:
      result.error ??
      dailyResult.error ??
      (agentsView.daemonRunning ? null : agentsView.message)
  })
}

async function storedSnapshot(orca: OrcaWorkerApi): Promise<HealthSnapshot> {
  const stored = await orca.storage.get(SNAPSHOT_KEY)
  if (stored && typeof stored === 'object') {
    return stored as HealthSnapshot
  }
  return latest
}

async function openBrowser(
  orca: OrcaWorkerApi,
  sessionId?: string
): Promise<{ opened: boolean; url: string | null; reason?: string }> {
  let snapshot = await storedSnapshot(orca)
  let target =
    (sessionId ? snapshot.sessions.find((row) => row.id === sessionId) : null) ??
    snapshot.primary

  if (!target?.webUrl) {
    snapshot = await buildSnapshot(orca)
    target =
      (sessionId ? snapshot.sessions.find((row) => row.id === sessionId) : null) ??
      snapshot.primary
  }

  if (!target?.webUrl) {
    await orca.notifications.show({
      title: 'Session Health',
      body: snapshot.error ?? 'No AgentsView session matches this workspace.'
    })
    return { opened: false, url: null, reason: 'no session' }
  }

  const opened = await openExternalUrl(target.webUrl)
  if (!opened.opened) {
    await orca.notifications.show({
      title: 'Session Health',
      body: opened.reason ?? `Could not open ${target.webUrl}`
    })
  }
  return { opened: opened.opened, url: target.webUrl, reason: opened.reason }
}

function schedulePoll(orca: OrcaWorkerApi): void {
  const globalRef = globalThis as typeof globalThis & {
    [POLL_HANDLE]?: ReturnType<typeof setInterval>
  }
  if (globalRef[POLL_HANDLE]) clearInterval(globalRef[POLL_HANDLE])

  void (async () => {
    const seconds = await readNumberSetting(orca, 'pollSeconds', 60)
    const intervalMs = Math.max(15, seconds) * 1000
    globalRef[POLL_HANDLE] = setInterval(() => {
      void buildSnapshot(orca)
    }, intervalMs)
  })()
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('health.get', async () => storedSnapshot(orca))
  orca.panels.handle('health.refresh', async () => buildSnapshot(orca))
  orca.panels.handle('health.detail', async ({ sessionId }) => fetchSessionDetail(sessionId))
  orca.panels.handle('health.verifyAgentsView', async () => {
    const snapshot = await buildSnapshot(orca)
    return snapshot.agentsView
  })
  orca.panels.handle('health.openBrowser', async ({ sessionId } = {}) => openBrowser(orca, sessionId))
  orca.panels.handle('health.getViewMode', async () => ({ mode: await readViewMode(orca) }))
  orca.panels.handle('health.setViewMode', async ({ mode }) => setViewMode(orca, mode))

  orca.commands.register('showDailySummary', async () => {
    await setViewMode(orca, 'summary')
    await buildSnapshot(orca)
    await orca.host.call('commands.run', { action: 'sidebar.right.toggle' })
    return 'Daily health summary'
  })

  orca.commands.register('showPanel', async () => {
    await setViewMode(orca, 'full')
    await orca.host.call('commands.run', { action: 'sidebar.right.toggle' })
    void buildSnapshot(orca)
    return 'Session Health panel'
  })

  orca.commands.register('refresh', async () => {
    const snapshot = await buildSnapshot(orca)
    return `Refreshed (${snapshot.sessions.length} sessions)`
  })

  orca.commands.register('openInBrowser', async () => openBrowser(orca))

  orca.events.on('workspace.changed', () => {
    void buildSnapshot(orca)
  })

  orca.events.on('agent.status.changed', () => {
    void buildSnapshot(orca)
  })

  orca.settings.onDidChange(() => {
    schedulePoll(orca)
    void buildSnapshot(orca)
  })

  schedulePoll(orca)
  void buildSnapshot(orca)
}

export function deactivate(): void {
  const globalRef = globalThis as typeof globalThis & {
    [POLL_HANDLE]?: ReturnType<typeof setInterval>
  }
  if (globalRef[POLL_HANDLE]) {
    clearInterval(globalRef[POLL_HANDLE])
    globalRef[POLL_HANDLE] = undefined
  }
}