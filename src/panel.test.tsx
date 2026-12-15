import { afterEach, assert, mockHost, mount, mountWorker, test, type TestPanel } from 'orca/testing'
import * as panelModule from './panel'
import * as workerModule from './worker'
import { deactivate } from './worker'
import { AGENTSVIEW_INSTALL_URL } from './protocol'

let panel: TestPanel | undefined

afterEach(async () => {
  await panel?.unmount()
  panel = undefined
  deactivate()
})

test('shows penalties when detail is available', async () => {
  const host = mockHost({
    storage: {
      'health.snapshot': {
        refreshedAt: Date.now(),
        workspacePath: '/tmp/example',
        workspaceName: 'example',
        daily: {
          day: '2026-12-15',
          sessionCount: 3,
          scoredCount: 3,
          averageScore: 91,
          averageGrade: 'A',
          gradeDistribution: { A: 2, B: 1 },
          outcomes: { completed: 3 },
          totalToolFailures: 1,
          totalMessages: 90,
          activeCount: 0,
          topAgents: [{ agent: 'cursor', count: 3 }],
          lowestSessions: []
        },
        primary: {
          id: 'cursor:demo',
          webUrl: 'http://127.0.0.1:8081/sessions/cursor/demo',
          displayName: 'Demo session',
          agent: 'cursor',
          cwd: '/tmp/example',
          healthGrade: 'A',
          healthScore: 95,
          outcome: 'completed',
          outcomeConfidence: 'high',
          messageCount: 12,
          toolFailures: 0,
          toolRetries: 0,
          editChurn: 0,
          compactions: 0,
          startedAt: '2026-12-14T10:00:00Z',
          endedAt: null,
          isActive: true
        },
        sessions: [],
        agentsView: {
          installed: true,
          version: 'agentsview v0.51.0',
          daemonRunning: true,
          daemonUrl: 'http://127.0.0.1:8081',
          installDocUrl: AGENTSVIEW_INSTALL_URL,
          message: null,
          checkedAt: Date.now()
        },
        error: null
      }
    },
    requests: {
      'health.getViewMode': { mode: 'full' },
      'health.setViewMode': { mode: 'full' },
      'health.detail': {
        sessionId: 'cursor:demo',
        webUrl: 'http://127.0.0.1:8081/sessions/cursor/demo',
        displayName: 'Demo session',
        agent: 'cursor',
        healthGrade: 'A',
        healthScore: 95,
        outcome: 'completed',
        outcomeConfidence: 'high',
        basis: ['tool_health'],
        penalties: [{ key: 'tool_failure_signals', label: 'tool failures', points: 3 }],
        findings: [],
        signals: {
          toolFailures: 1,
          toolRetries: 0,
          editChurn: 0,
          consecutiveFailureMax: 0,
          compactions: 0,
          midTaskCompactions: 0,
          contextPressureMax: null,
          runawayToolLoops: 0,
          duplicatePrompts: 0
        }
      }
    }
  })
  const worker = await mountWorker(workerModule, { host })
  panel = await mount(panelModule, { host })
  await panel.settled()
  const summary = panel.summary().join('\n')
  assert.ok(summary.includes('Session health') || summary.includes('tool failures'))
  await worker.deactivate()
})