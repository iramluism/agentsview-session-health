export const STATUS_TOOLTIP_MAX = 256
export const STATUS_SESSION_TITLE_MAX = 72

export function truncateTooltip(text: string, max = STATUS_TOOLTIP_MAX): string {
  const normalized = text.trim()
  if (normalized.length <= max) return normalized
  return `${normalized.slice(0, Math.max(0, max - 1))}…`
}

export function compactSessionTitle(title: string, max = STATUS_SESSION_TITLE_MAX): string {
  return truncateTooltip(title.replace(/\s+/g, ' '), max)
}