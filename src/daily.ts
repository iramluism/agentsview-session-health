import { scoreToGrade } from './grades'
import type { DailyHealthSummary, HealthGrade, SessionRow } from './protocol'

export function localDayIso(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

type SummarizeInput = Pick<
  SessionRow,
  | 'id'
  | 'displayName'
  | 'agent'
  | 'healthGrade'
  | 'healthScore'
  | 'outcome'
  | 'toolFailures'
  | 'messageCount'
  | 'isActive'
>

export function summarizeDailyHealth(
  sessions: SummarizeInput[],
  day: string
): DailyHealthSummary {
  const scores = sessions
    .map((row) => row.healthScore)
    .filter((score): score is number => typeof score === 'number')
  const averageScore =
    scores.length > 0 ? Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10 : null

  const gradeDistribution: Record<string, number> = {}
  for (const row of sessions) {
    const grade = row.healthGrade && row.healthGrade !== '-' ? row.healthGrade : '—'
    gradeDistribution[grade] = (gradeDistribution[grade] ?? 0) + 1
  }

  const outcomes: Record<string, number> = {}
  for (const row of sessions) {
    const outcome = row.outcome || 'unknown'
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
  }

  const agents: Record<string, number> = {}
  for (const row of sessions) {
    agents[row.agent] = (agents[row.agent] ?? 0) + 1
  }

  const topAgents = Object.entries(agents)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([agent, count]) => ({ agent, count }))

  const lowestSessions = [...sessions]
    .filter((row) => typeof row.healthScore === 'number')
    .sort((a, b) => (a.healthScore ?? 100) - (b.healthScore ?? 100))
    .slice(0, 3)
    .map((row) => ({
      id: row.id,
      displayName: row.displayName,
      healthGrade: row.healthGrade,
      healthScore: row.healthScore
    }))

  return {
    day,
    sessionCount: sessions.length,
    scoredCount: scores.length,
    averageScore,
    averageGrade: averageScore !== null ? scoreToGrade(averageScore) : ('—' as HealthGrade),
    gradeDistribution,
    outcomes,
    totalToolFailures: sessions.reduce((sum, row) => sum + row.toolFailures, 0),
    totalMessages: sessions.reduce((sum, row) => sum + row.messageCount, 0),
    activeCount: sessions.filter((row) => row.isActive).length,
    topAgents,
    lowestSessions
  }
}

export function formatGradeDistribution(distribution: Record<string, number>): string {
  const order = ['A', 'B', 'C', 'D', 'F', '—', '-']
  return Object.entries(distribution)
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]) || a[0].localeCompare(b[0]))
    .map(([grade, count]) => `${grade}:${count}`)
    .join(' ')
}

export function formatDailyTooltip(daily: DailyHealthSummary): string {
  const score =
    daily.averageScore !== null ? `${daily.averageScore} avg · grade ${daily.averageGrade}` : 'No scored sessions'
  const grades = formatGradeDistribution(daily.gradeDistribution)
  return [
    `Today's health (all chats)`,
    daily.day,
    `${daily.sessionCount} sessions · ${score}`,
    grades ? `Grades ${grades}` : null,
    `${daily.totalToolFailures} tool failures · ${daily.totalMessages} messages`,
    daily.activeCount > 0 ? `${daily.activeCount} active now` : null
  ]
    .filter(Boolean)
    .join('\n')
}