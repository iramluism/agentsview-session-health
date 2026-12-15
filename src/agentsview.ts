import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { localDayIso, summarizeDailyHealth } from './daily'
import { formatPenalty } from './labels'
import type {
  AgentsViewStatus,
  DailyHealthSummary,
  FrictionFinding,
  HealthGrade,
  PenaltyChip,
  SessionDetail,
  SessionRow
} from './protocol'
import { AGENTSVIEW_INSTALL_URL } from './protocol'

const execFileAsync = promisify(execFile)

export async function checkAgentsViewAvailability(): Promise<AgentsViewStatus> {
  const checkedAt = Date.now()
  const base = {
    installDocUrl: AGENTSVIEW_INSTALL_URL,
    checkedAt
  }

  try {
    const { stdout: versionOut } = await execFileAsync('agentsview', ['--version'], {
      timeout: 8_000
    })
    const version = (versionOut.trim().split('\n')[0] ?? versionOut.trim()) || null
    let daemonRunning = false
    let daemonUrl: string | null = null
    let message: string | null = null

    try {
      const { stdout: statusOut } = await execFileAsync('agentsview', ['daemon', 'status'], {
        timeout: 8_000
      })
      daemonRunning = /running at/i.test(statusOut)
      const match = statusOut.match(/running at (https?:\/\/\S+)/i)
      daemonUrl = match?.[1] ?? null
      if (!daemonRunning) {
        message = 'AgentsView is installed but the daemon is not running. Try agentsview daemon start.'
      }
    } catch {
      daemonRunning = false
      message = 'AgentsView is installed but the daemon is not running. Try agentsview daemon start.'
    }

    return {
      ...base,
      installed: true,
      version,
      daemonRunning,
      daemonUrl,
      message
    }
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    if (err.code === 'ENOENT') {
      return {
        ...base,
        installed: false,
        version: null,
        daemonRunning: false,
        daemonUrl: null,
        message: 'AgentsView CLI not found on PATH.'
      }
    }
    return {
      ...base,
      installed: false,
      version: null,
      daemonRunning: false,
      daemonUrl: null,
      message: err.message || 'Could not run agentsview.'
    }
  }
}

type RawSession = {
  id?: string
  web_url?: string
  display_name?: string
  agent?: string
  cwd?: string
  health_grade?: HealthGrade
  health_score?: number | null
  outcome?: string
  outcome_confidence?: string
  message_count?: number
  tool_failure_signal_count?: number
  tool_retry_count?: number
  edit_churn_count?: number
  compaction_count?: number
  started_at?: string
  ended_at?: string | null
  signals_pending_since?: string | null
}

function normalizePath(path: string): string {
  return path.replace(/\/+$/, '')
}

/** Strip occasional AgentsView stderr warnings that land ahead of the JSON line. */
export function parseSessionListJson(stdout: string): string {
  const lines = stdout.trim().split('\n')
  const jsonLine = lines.find((line) => line.startsWith('{') || line.startsWith('['))
  return jsonLine ?? stdout
}

export function sessionMatchesWorkspace(sessionCwd: string | undefined, workspacePath: string): boolean {
  if (!sessionCwd) return false
  const cwd = normalizePath(sessionCwd)
  const root = normalizePath(workspacePath)
  return cwd === root || cwd.startsWith(`${root}/`)
}

function toRow(raw: RawSession): SessionRow | null {
  if (!raw.id || !raw.web_url) return null
  const endedAt = raw.ended_at ?? null
  const pending = raw.signals_pending_since ?? null
  return {
    id: raw.id,
    webUrl: raw.web_url,
    displayName: raw.display_name ?? raw.id,
    agent: raw.agent ?? 'unknown',
    cwd: raw.cwd ?? '',
    healthGrade: raw.health_grade ?? '-',
    healthScore: typeof raw.health_score === 'number' ? raw.health_score : null,
    outcome: raw.outcome ?? 'unknown',
    outcomeConfidence: raw.outcome_confidence ?? 'low',
    messageCount: raw.message_count ?? 0,
    toolFailures: raw.tool_failure_signal_count ?? 0,
    toolRetries: raw.tool_retry_count ?? 0,
    editChurn: raw.edit_churn_count ?? 0,
    compactions: raw.compaction_count ?? 0,
    startedAt: raw.started_at ?? '',
    endedAt,
    isActive: pending !== null || endedAt === null
  }
}

function sortSessions(a: SessionRow, b: SessionRow): number {
  if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
  return b.startedAt.localeCompare(a.startedAt)
}

export async function fetchDailyHealthSummary(options?: {
  day?: string
  limit?: number
}): Promise<{ daily: DailyHealthSummary | null; error: string | null }> {
  const day = options?.day ?? localDayIso()
  const limit = String(options?.limit ?? 500)
  try {
    const { stdout } = await execFileAsync(
      'agentsview',
      [
        'session',
        'list',
        '--since',
        day,
        '--limit',
        limit,
        '--include-one-shot',
        '--format',
        'json'
      ],
      { maxBuffer: 8 * 1024 * 1024, timeout: 25_000 }
    )
    const payload = JSON.parse(parseSessionListJson(stdout)) as { sessions?: RawSession[] }
    const rows = (payload.sessions ?? [])
      .map(toRow)
      .filter((row): row is SessionRow => row !== null)
    return { daily: summarizeDailyHealth(rows, day), error: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('ENOENT')) {
      return {
        daily: null,
        error: 'AgentsView CLI not found. Install agentsview and ensure `agentsview daemon status` works.'
      }
    }
    return { daily: null, error: message }
  }
}

export async function fetchWorkspaceSessions(options: {
  workspacePath: string
  sinceDays: number
  limit?: number
}): Promise<{ sessions: SessionRow[]; error: string | null }> {
  const since = `${options.sinceDays}d`
  const limit = String(options.limit ?? 80)
  try {
    const { stdout } = await execFileAsync(
      'agentsview',
      [
        'session',
        'list',
        '--since',
        since,
        '--limit',
        limit,
        // Orca worker / handoff chats are often a single user turn; default list hides them.
        '--include-one-shot',
        '--format',
        'json'
      ],
      { maxBuffer: 8 * 1024 * 1024, timeout: 20_000 }
    )
    const payload = JSON.parse(parseSessionListJson(stdout)) as { sessions?: RawSession[] }
    const rows = (payload.sessions ?? [])
      .map(toRow)
      .filter((row): row is SessionRow => row !== null)
      .filter((row) => sessionMatchesWorkspace(row.cwd, options.workspacePath))
      .sort(sortSessions)
    return { sessions: rows, error: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('ENOENT')) {
      return {
        sessions: [],
        error: 'AgentsView CLI not found. Install agentsview and ensure `agentsview daemon status` works.'
      }
    }
    return { sessions: [], error: message }
  }
}

type RawHealth = {
  id?: string
  web_url?: string
  display_name?: string
  agent?: string
  health_grade?: HealthGrade
  health_score?: number | null
  outcome?: string
  outcome_confidence?: string
  health_score_basis?: string[]
  health_penalties?: Record<string, number>
  tool_failure_signal_count?: number
  tool_retry_count?: number
  edit_churn_count?: number
  consecutive_failure_max?: number
  compaction_count?: number
  mid_task_compaction_count?: number
  context_pressure_max?: number | null
  quality_signals?: {
    runaway_tool_loop_count?: number
    duplicate_prompt_count?: number
  }
}

type RawFinding = {
  kind?: string
  tool_name?: string
  message_ordinal?: number
  text?: string
  fingerprint?: string
}

const FRICTION_PRIORITY: Record<string, number> = {
  error: 0,
  frustration: 1,
  correction: 2,
  workaround: 3,
  pattern: 4,
  deferral: 5,
  interruption: 6
}

function penaltyChips(raw: Record<string, number> | undefined): PenaltyChip[] {
  if (!raw) return []
  return Object.entries(raw)
    .filter(([, points]) => typeof points === 'number' && points > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, points]) => ({
      key,
      label: formatPenalty(key),
      points
    }))
}

function pickFindings(raw: RawFinding[] | undefined): FrictionFinding[] {
  const seen = new Set<string>()
  const picked: FrictionFinding[] = []
  const sorted = [...(raw ?? [])].sort((a, b) => {
    const pa = FRICTION_PRIORITY[a.kind ?? ''] ?? 9
    const pb = FRICTION_PRIORITY[b.kind ?? ''] ?? 9
    return pa - pb || (a.message_ordinal ?? 0) - (b.message_ordinal ?? 0)
  })

  for (const item of sorted) {
    if (!item.text && !item.kind) continue
    const dedupeKey = item.fingerprint ?? `${item.kind}:${item.tool_name}:${item.text?.slice(0, 80)}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    picked.push({
      kind: item.kind ?? 'unknown',
      toolName: item.tool_name ?? null,
      messageOrdinal: typeof item.message_ordinal === 'number' ? item.message_ordinal : null,
      text: item.text ?? ''
    })
    if (picked.length >= 8) break
  }
  return picked
}

export async function fetchSessionDetail(sessionId: string): Promise<SessionDetail> {
  const [healthStdout, findingsStdout] = await Promise.all([
    execFileAsync('agentsview', ['session', 'health', sessionId, '--format', 'json'], {
      maxBuffer: 4 * 1024 * 1024,
      timeout: 20_000
    }),
    execFileAsync(
      'agentsview',
      ['friction', 'findings', '--session', sessionId, '--limit', '40', '--format', 'json'],
      { maxBuffer: 4 * 1024 * 1024, timeout: 20_000 }
    )
  ])

  const health = JSON.parse(healthStdout.stdout) as RawHealth
  const findingsPayload = JSON.parse(findingsStdout.stdout) as { findings?: RawFinding[] }

  return {
    sessionId: health.id ?? sessionId,
    webUrl: health.web_url ?? '',
    displayName: health.display_name ?? sessionId,
    agent: health.agent ?? 'unknown',
    healthGrade: health.health_grade ?? '-',
    healthScore: typeof health.health_score === 'number' ? health.health_score : null,
    outcome: health.outcome ?? 'unknown',
    outcomeConfidence: health.outcome_confidence ?? 'low',
    basis: health.health_score_basis ?? [],
    penalties: penaltyChips(health.health_penalties),
    findings: pickFindings(findingsPayload.findings),
    signals: {
      toolFailures: health.tool_failure_signal_count ?? 0,
      toolRetries: health.tool_retry_count ?? 0,
      editChurn: health.edit_churn_count ?? 0,
      consecutiveFailureMax: health.consecutive_failure_max ?? 0,
      compactions: health.compaction_count ?? 0,
      midTaskCompactions: health.mid_task_compaction_count ?? 0,
      contextPressureMax:
        typeof health.context_pressure_max === 'number' ? health.context_pressure_max : null,
      runawayToolLoops: health.quality_signals?.runaway_tool_loop_count ?? 0,
      duplicatePrompts: health.quality_signals?.duplicate_prompt_count ?? 0
    }
  }
}

export async function openExternalUrl(url: string): Promise<{ opened: boolean; reason?: string }> {
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open'
  const args =
    process.platform === 'win32' ? ['/c', 'start', '', url] : process.platform === 'darwin' ? [url] : [url]
  try {
    await execFileAsync(opener, args, { timeout: 10_000 })
    return { opened: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { opened: false, reason: message }
  }
}
