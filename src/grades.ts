import type { HealthGrade } from './protocol'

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