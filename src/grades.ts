import type { HealthGrade } from './protocol'

/** Mirrors AgentsView session health grading from numeric score. */
export function scoreToGrade(score: number): HealthGrade {
  if (score >= 90) return 'A'
  if (score >= 80) return 'B'
  if (score >= 70) return 'C'
  if (score >= 60) return 'D'
  return 'F'
}

export function gradeTone(grade: HealthGrade): 'success' | 'warning' | 'danger' | 'neutral' {
  if (grade === 'A' || grade === 'B') return 'success'
  if (grade === 'C') return 'warning'
  if (grade === 'D' || grade === 'F') return 'danger'
  return 'neutral'
}

export function outcomeTone(outcome: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (outcome === 'completed') return 'success'
  if (outcome === 'abandoned') return 'warning'
  if (outcome === 'errored') return 'danger'
  return 'neutral'
}