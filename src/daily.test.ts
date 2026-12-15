import { assert, test } from 'orca/testing'
import { formatDailyTooltip, summarizeDailyHealth } from './daily'
import { scoreToGrade } from './grades'

test('scoreToGrade matches AgentsView buckets', () => {
  assert.equal(scoreToGrade(95), 'A')
  assert.equal(scoreToGrade(90), 'A')
  assert.equal(scoreToGrade(89), 'B')
  assert.equal(scoreToGrade(70), 'C')
  assert.equal(scoreToGrade(59), 'F')
})

test('summarizeDailyHealth averages scores and counts grades', () => {
  const summary = summarizeDailyHealth(
    [
      {
        id: 'a',
        displayName: 'Alpha',
        agent: 'claude',
        healthGrade: 'A',
        healthScore: 95,
        outcome: 'completed',
        toolFailures: 0,
        messageCount: 10,
        isActive: false
      },
      {
        id: 'b',
        displayName: 'Beta',
        agent: 'cursor',
        healthGrade: 'C',
        healthScore: 75,
        outcome: 'abandoned',
        toolFailures: 2,
        messageCount: 4,
        isActive: true
      }
    ],
    '2026-12-15'
  )

  assert.equal(summary.day, '2026-12-15')
  assert.equal(summary.sessionCount, 2)
  assert.equal(summary.averageScore, 85)
  assert.equal(summary.averageGrade, 'B')
  assert.deepEqual(summary.gradeDistribution, { A: 1, C: 1 })
  assert.equal(summary.totalToolFailures, 2)
  assert.equal(summary.activeCount, 1)
  assert.equal(summary.lowestSessions[0]?.id, 'b')
})

test('formatDailyTooltip includes headline stats', () => {
  const tooltip = formatDailyTooltip(
    summarizeDailyHealth(
      [
        {
          id: 'a',
          displayName: 'Alpha',
          agent: 'claude',
          healthGrade: 'A',
          healthScore: 92,
          outcome: 'completed',
          toolFailures: 1,
          messageCount: 8,
          isActive: false
        }
      ],
      '2026-12-15'
    )
  )
  assert.match(tooltip, /Today's health/)
  assert.match(tooltip, /92 avg/)
  assert.match(tooltip, /1 sessions/)
})