import { defineCheck } from 'orca/testing'
import type { AgentsViewStatus, HealthSnapshot, SessionDetail } from './protocol'
import { AGENTSVIEW_INSTALL_URL } from './protocol'

const agentsViewOk: AgentsViewStatus = {
  installed: true,
  version: 'agentsview v0.51.0',
  daemonRunning: true,
  daemonUrl: 'http://127.0.0.1:8081',
  installDocUrl: AGENTSVIEW_INSTALL_URL,
  message: null,
  checkedAt: Date.parse('2026-12-14T12:00:00Z')
}

const goodSession = {
  id: 'cursor:demo',
  webUrl: 'http://127.0.0.1:8081/sessions/cursor/demo',
  displayName: 'Implement auth flow',
  agent: 'cursor',
  cwd: '/tmp/example',
  healthGrade: 'B',
  healthScore: 82,
  outcome: 'completed',
  outcomeConfidence: 'high',
  messageCount: 48,
  toolFailures: 1,
  toolRetries: 0,
  editChurn: 0,
  compactions: 0,
  startedAt: '2026-12-14T10:00:00Z',
  endedAt: '2026-12-14T11:00:00Z',
  isActive: false
}

const daily = {
  day: '2026-12-14',
  sessionCount: 6,
  scoredCount: 6,
  averageScore: 88,
  averageGrade: 'B' as const,
  gradeDistribution: { A: 3, B: 2, C: 1 },
  outcomes: { completed: 5, unknown: 1 },
  totalToolFailures: 4,
  totalMessages: 420,
  activeCount: 1,
  topAgents: [{ agent: 'cursor', count: 4 }, { agent: 'claude', count: 2 }],
  lowestSessions: [
    {
      id: 'cursor:low',
      displayName: 'Slow session',
      healthGrade: 'C' as const,
      healthScore: 72
    }
  ]
}

const snapshot: HealthSnapshot = {
  refreshedAt: Date.parse('2026-12-14T12:00:00Z'),
  workspacePath: '/tmp/example',
  workspaceName: 'example',
  daily,
  primary: goodSession,
  sessions: [goodSession],
  agentsView: agentsViewOk,
  error: null
}

const agentsViewMissing: AgentsViewStatus = {
  installed: false,
  version: null,
  daemonRunning: false,
  daemonUrl: null,
  installDocUrl: AGENTSVIEW_INSTALL_URL,
  message: 'AgentsView CLI not found on PATH.',
  checkedAt: Date.parse('2026-12-14T12:00:00Z')
}

const detail: SessionDetail = {
  sessionId: goodSession.id,
  webUrl: goodSession.webUrl,
  displayName: goodSession.displayName,
  agent: goodSession.agent,
  healthGrade: 'B',
  healthScore: 82,
  outcome: 'completed',
  outcomeConfidence: 'high',
  basis: ['outcome', 'tool_health', 'prompt_quality'],
  penalties: [
    { key: 'tool_failure_signals', label: 'tool failures', points: 6 },
    { key: 'stuck_repeated_prompts', label: 'stuck repeated prompts', points: 4 }
  ],
  findings: [
    {
      kind: 'error',
      toolName: 'Bash',
      messageOrdinal: 102,
      text: 'Exit code 1: missing apache httpd packages.'
    },
    {
      kind: 'workaround',
      toolName: 'Todo',
      messageOrdinal: 208,
      text: '213 tests green and pre-commit passed before PR.'
    }
  ],
  signals: {
    toolFailures: 2,
    toolRetries: 0,
    editChurn: 0,
    consecutiveFailureMax: 3,
    compactions: 0,
    midTaskCompactions: 0,
    contextPressureMax: 0.22,
    runawayToolLoops: 1,
    duplicatePrompts: 0
  }
}

export default defineCheck({
  empty: {},
  populated: {
    requests: {
      'health.get': snapshot,
      'health.getViewMode': { mode: 'full' },
      'health.setViewMode': { mode: 'full' },
      'health.detail': detail
    }
  },
  missingAgentsView: {
    requests: {
      'health.get': {
        ...snapshot,
        primary: null,
        sessions: [],
        agentsView: agentsViewMissing,
        error: agentsViewMissing.message
      }
    }
  }
})