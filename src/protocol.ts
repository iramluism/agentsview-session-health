export const AGENTSVIEW_INSTALL_URL = 'https://www.agentsview.io/docs/quickstart/'

export type HealthViewMode = 'summary' | 'full'

export type HealthGrade = 'A' | 'B' | 'C' | 'D' | 'F' | '-' | string

export interface AgentsViewStatus {
  installed: boolean
  version: string | null
  daemonRunning: boolean
  daemonUrl: string | null
  installDocUrl: string
  message: string | null
  checkedAt: number
}

export interface SessionRow {
  id: string
  webUrl: string
  displayName: string
  agent: string
  cwd: string
  healthGrade: HealthGrade
  healthScore: number | null
  outcome: string
  outcomeConfidence: string
  messageCount: number
  toolFailures: number
  toolRetries: number
  editChurn: number
  compactions: number
  startedAt: string
  endedAt: string | null
  isActive: boolean
}

export interface PenaltyChip {
  key: string
  label: string
  points: number
}

export interface FrictionFinding {
  kind: string
  toolName: string | null
  messageOrdinal: number | null
  text: string
}

export interface SessionDetail {
  sessionId: string
  webUrl: string
  displayName: string
  agent: string
  healthGrade: HealthGrade
  healthScore: number | null
  outcome: string
  outcomeConfidence: string
  basis: string[]
  penalties: PenaltyChip[]
  findings: FrictionFinding[]
  signals: {
    toolFailures: number
    toolRetries: number
    editChurn: number
    consecutiveFailureMax: number
    compactions: number
    midTaskCompactions: number
    contextPressureMax: number | null
    runawayToolLoops: number
    duplicatePrompts: number
  }
}

export interface DailyHealthSummary {
  day: string
  sessionCount: number
  scoredCount: number
  averageScore: number | null
  averageGrade: HealthGrade
  gradeDistribution: Record<string, number>
  outcomes: Record<string, number>
  totalToolFailures: number
  totalMessages: number
  activeCount: number
  topAgents: { agent: string; count: number }[]
  lowestSessions: {
    id: string
    displayName: string
    healthGrade: HealthGrade
    healthScore: number | null
  }[]
}

export interface HealthSnapshot {
  refreshedAt: number
  workspacePath: string | null
  workspaceName: string | null
  daily: DailyHealthSummary | null
  primary: SessionRow | null
  sessions: SessionRow[]
  agentsView: AgentsViewStatus
  error: string | null
}

export {}

declare module 'orca' {
  interface PluginRequests {
    'health.get': { output: HealthSnapshot }
    'health.refresh': { output: HealthSnapshot }
    'health.detail': { input: { sessionId: string }; output: SessionDetail }
    'health.verifyAgentsView': { output: AgentsViewStatus }
    'health.openBrowser': {
      input?: { sessionId?: string }
      output: { opened: boolean; url: string | null; reason?: string }
    }
    'health.getViewMode': { output: { mode: HealthViewMode } }
    'health.setViewMode': { input: { mode: HealthViewMode }; output: { mode: HealthViewMode } }
  }
  interface PluginPanelEvents {
    'health.updated': HealthSnapshot
    'health.viewMode': { mode: HealthViewMode }
  }
}