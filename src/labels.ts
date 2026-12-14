const BASIS_LABELS: Record<string, string> = {
  outcome: 'Outcome',
  tool_health: 'Tool health',
  context_pressure: 'Context pressure',
  prompt_quality: 'Prompt quality',
  context_quality: 'Context quality',
  workflow_quality: 'Workflow quality'
}

const PENALTY_LABELS: Record<string, string> = {
  errored: 'errored outcome',
  abandoned: 'abandoned outcome',
  tool_failure_signals: 'tool failures',
  tool_retries: 'tool retries',
  edit_churn: 'edit churn',
  consecutive_failures: 'consecutive failures',
  stuck_repeated_prompts: 'stuck repeated prompts',
  repeated_failing_tool_cycles: 'repeated failing tool cycles',
  compactions: 'compactions',
  mid_task_compactions: 'mid-task compactions',
  context_pressure: 'context pressure',
  short_prompts: 'short prompts',
  missing_success_criteria: 'missing success criteria',
  runaway_tool_loop: 'runaway tool loop'
}

const FRICTION_KIND_TONE: Record<string, 'danger' | 'warning' | 'success' | 'neutral' | 'accent'> = {
  error: 'danger',
  correction: 'warning',
  workaround: 'accent',
  deferral: 'neutral',
  pattern: 'warning',
  frustration: 'danger',
  interruption: 'neutral'
}

export function formatBasis(key: string): string {
  return BASIS_LABELS[key] ?? key.replaceAll('_', ' ')
}

export function formatPenalty(key: string): string {
  return PENALTY_LABELS[key] ?? key.replaceAll('_', ' ')
}

export function frictionKindTone(kind: string): 'danger' | 'warning' | 'success' | 'neutral' | 'accent' {
  return FRICTION_KIND_TONE[kind] ?? 'neutral'
}

export function truncateText(text: string, max = 220): string {
  const compact = text.replace(/\s+/g, ' ').trim()
  if (compact.length <= max) return compact
  return `${compact.slice(0, max - 1)}…`
}