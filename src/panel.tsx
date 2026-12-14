import {
  atom,
  Badge,
  Box,
  Button,
  Callout,
  Card,
  Heading,
  IconButton,
  KeyValue,
  Link,
  List,
  ListItem,
  plugin,
  read,
  RelativeTime,
  Row,
  set,
  shell,
  Spinner,
  Stack,
  Text,
  type PanelContext
} from 'orca'
import { gradeTone, outcomeTone } from './grades'
import { formatBasis, truncateText } from './labels'
import type { AgentsViewStatus, HealthSnapshot, SessionDetail, SessionRow } from './protocol'
import { AGENTSVIEW_INSTALL_URL } from './protocol'

const snapshot = atom<HealthSnapshot | null>(null)
const detail = atom<SessionDetail | null>(null)
const loading = atom(false)
const detailLoading = atom(false)
const verifyingAgentsView = atom(false)
const selectedId = atom<string | null>(null)

async function verifyAgentsViewInstall(): Promise<void> {
  set(verifyingAgentsView, true)
  try {
    const status = await plugin.request('health.verifyAgentsView')
    const current = read(snapshot)
    if (current) {
      set(snapshot, { ...current, agentsView: status, error: status.installed ? current.error : status.message })
    } else {
      await loadSnapshot(true)
    }
    if (status.installed) await loadSnapshot(true)
  } finally {
    set(verifyingAgentsView, false)
  }
}

function AgentsViewSetup({ status, busy }: { status: AgentsViewStatus; busy: boolean }) {
  const installUrl = status.installDocUrl || AGENTSVIEW_INSTALL_URL
  const title = status.installed ? 'AgentsView needs attention' : 'AgentsView is not installed'
  const tone = status.installed ? 'warning' : 'danger'

  return (
    <Callout tone={tone} title={title} icon={status.installed ? 'warning' : 'error'}>
      <Stack gap="sm">
        <Text>
          {status.installed
            ? status.message ??
              'The CLI is on PATH but the background daemon is not running yet.'
            : 'Session Health reads local session intelligence through the AgentsView CLI. Install it on this machine first.'}
        </Text>
        {status.installed && status.version ? (
          <Text muted size="sm">
            Detected {status.version}
            {status.daemonUrl ? ` · daemon ${status.daemonUrl}` : ''}
          </Text>
        ) : null}
        <Row gap="xs" wrap>
          <Button
            icon="refresh"
            onPress={() => {
              if (!busy) void verifyAgentsViewInstall()
            }}
          >
            {busy ? 'Checking…' : 'Check installation'}
          </Button>
          {!status.installed ? (
            <Button
              variant="outline"
              icon="open-external"
              onPress={() => {
                void shell.openExternal(installUrl)
              }}
            >
              Install AgentsView locally
            </Button>
          ) : null}
          <Link href={installUrl}>Official install guide</Link>
        </Row>
      </Stack>
    </Callout>
  )
}

async function loadDetail(sessionId: string): Promise<void> {
  set(detailLoading, true)
  try {
    const answer = await plugin.request('health.detail', { sessionId })
    set(detail, answer)
  } finally {
    set(detailLoading, false)
  }
}

async function loadSnapshot(force = false): Promise<void> {
  set(loading, true)
  try {
    const answer = force
      ? await plugin.request('health.refresh')
      : await plugin.request('health.get')
    set(snapshot, answer)
    const current = read(selectedId)
    const target =
      (current ? answer.sessions.find((row) => row.id === current) : null) ??
      answer.primary
    if (target) {
      set(selectedId, target.id)
      await loadDetail(target.id)
    } else {
      set(selectedId, null)
      set(detail, null)
    }
  } finally {
    set(loading, false)
  }
}

function selectSession(row: SessionRow): void {
  set(selectedId, row.id)
  void loadDetail(row.id)
}

function HealthHeader({ detailData }: { detailData: SessionDetail }) {
  const score =
    detailData.healthScore !== null ? `${detailData.healthScore} / 100` : 'Unscored'

  return (
    <Stack gap="sm">
      <Row justify="between" align="center">
        <Heading level={2}>Session health</Heading>
        <Badge tone={outcomeTone(detailData.outcome)}>
          {detailData.outcome} · {detailData.outcomeConfidence}
        </Badge>
      </Row>
      <Row gap="md" align="center">
        <Badge tone={gradeTone(detailData.healthGrade)}>{detailData.healthGrade}</Badge>
        <Text weight="semibold" size="md">
          {score}
        </Text>
      </Row>
      {detailData.basis.length > 0 ? (
        <Stack gap="xs">
          <Text muted size="xs">
            Based on
          </Text>
          <Row gap="xs" wrap>
            {detailData.basis.map((item) => (
              <Badge key={item} tone="neutral">
                {formatBasis(item)}
              </Badge>
            ))}
          </Row>
        </Stack>
      ) : null}
      {detailData.penalties.length > 0 ? (
        <Stack gap="xs">
          <Text muted size="xs">
            Penalties
          </Text>
          <Row gap="xs" wrap>
            {detailData.penalties.map((penalty) => (
              <Badge key={penalty.key} tone="danger">
                -{penalty.points} {penalty.label}
              </Badge>
            ))}
          </Row>
        </Stack>
      ) : (
        <Text muted size="sm">
          No penalties recorded for this session yet.
        </Text>
      )}
    </Stack>
  )
}

function FrictionSection({ detailData }: { detailData: SessionDetail }) {
  if (detailData.findings.length === 0) {
    return (
      <Card title="Friction findings" description="No stored findings for this session.">
        <Text muted size="sm">
          Errors and workarounds appear here when the friction log has indexed this session.
        </Text>
      </Card>
    )
  }

  return (
    <Card title={`Friction findings ${detailData.findings.length}`}>
      <List label="Friction findings">
        {detailData.findings.map((finding, index) => (
          <ListItem
            key={`${finding.kind}-${finding.messageOrdinal ?? index}`}
            title={truncateText(finding.text, 180)}
            description={[
              finding.kind,
              finding.toolName ?? null,
              finding.messageOrdinal !== null ? `Message ${finding.messageOrdinal}` : null
            ]
              .filter(Boolean)
              .join(' · ')}
            icon={finding.kind === 'error' ? 'error' : finding.kind === 'workaround' ? 'check' : 'info'}
          />
        ))}
      </List>
    </Card>
  )
}

function SignalsSection({ detailData }: { detailData: SessionDetail }) {
  const items = [
    { key: 'Tool failures', value: String(detailData.signals.toolFailures) },
    { key: 'Retries', value: String(detailData.signals.toolRetries) },
    { key: 'Edit churn', value: String(detailData.signals.editChurn) },
    {
      key: 'Failure streak max',
      value: String(detailData.signals.consecutiveFailureMax)
    },
    { key: 'Compactions', value: String(detailData.signals.compactions) },
    {
      key: 'Mid-task compactions',
      value: String(detailData.signals.midTaskCompactions)
    },
    {
      key: 'Context pressure max',
      value:
        detailData.signals.contextPressureMax !== null
          ? detailData.signals.contextPressureMax.toFixed(3)
          : '—'
    },
    {
      key: 'Runaway tool loops',
      value: String(detailData.signals.runawayToolLoops)
    },
    {
      key: 'Duplicate prompts',
      value: String(detailData.signals.duplicatePrompts)
    }
  ]

  return <KeyValue label="Signals behind the score" items={items} />
}

function SessionHealthBody({
  row,
  detailData
}: {
  row: SessionRow
  detailData: SessionDetail | null
}) {
  const data = detailData

  return (
    <Stack gap="md">
      <Text weight="medium">{row.displayName}</Text>
      <Text muted size="sm">
        {row.agent} · {row.messageCount} messages
        {row.isActive ? ' · active' : ''}
      </Text>

      {data ? (
        <>
          <HealthHeader detailData={data} />
          <FrictionSection detailData={data} />
          {(data.signals.runawayToolLoops > 0 || data.signals.consecutiveFailureMax >= 3) && (
            <Callout tone="warning" title="Observed patterns" icon="warning">
              <Text>
                {data.signals.runawayToolLoops > 0
                  ? `${data.signals.runawayToolLoops} runaway tool loop(s). `
                  : ''}
                {data.signals.consecutiveFailureMax >= 3
                  ? `Longest failure streak: ${data.signals.consecutiveFailureMax} calls. `
                  : ''}
                Open in AgentsView for full tool sequences and transcript links.
              </Text>
            </Callout>
          )}
          <SignalsSection detailData={data} />
        </>
      ) : (
        <Callout tone="neutral" title="Loading diagnostics">
          <Text>Fetching penalties and friction findings…</Text>
        </Callout>
      )}

      <Row gap="xs">
        <Button
          icon="open-external"
          onPress={() => {
            void shell.openExternal(row.webUrl)
          }}
        >
          Open in AgentsView
        </Button>
        <Link href="https://www.agentsview.io/docs/session-intelligence/">How scores work</Link>
      </Row>
    </Stack>
  )
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(
    plugin.on('health.updated', (payload) => {
      set(snapshot, payload)
      const current = read(selectedId)
      if (current) void loadDetail(current)
    })
  )
  void loadSnapshot(false)
}

export default function Panel() {
  const data = read(snapshot)
  const detailData = read(detail)
  const busy = read(loading)
  const busyDetail = read(detailLoading)
  const verifying = read(verifyingAgentsView)
  const selected = read(selectedId)
  const primary = data?.primary ?? null
  const chosen =
    (selected ? data?.sessions.find((row) => row.id === selected) : null) ?? primary ?? null
  const agentsView = data?.agentsView
  const agentsViewReady = agentsView?.installed && agentsView.daemonRunning

  return (
    <Stack gap="md">
      <Row justify="between" align="center">
        <Heading>Session Health</Heading>
        <Row gap="xs">
          {busy || busyDetail ? <Spinner label="Refreshing" labelHidden /> : null}
          <IconButton
            icon="refresh"
            label="Refresh"
            variant="ghost"
            onPress={() => {
              void loadSnapshot(true)
            }}
          />
        </Row>
      </Row>

      {agentsView && (!agentsView.installed || !agentsView.daemonRunning) ? (
        <AgentsViewSetup status={agentsView} busy={verifying || busy} />
      ) : null}

      {data?.error && agentsViewReady ? (
        <Callout
          tone={data.error === 'No focused workspace.' ? 'neutral' : 'danger'}
          title={data.error === 'No focused workspace.' ? 'Waiting for workspace' : 'Could not load'}
        >
          <Text>{data.error}</Text>
        </Callout>
      ) : null}

      {agentsViewReady && data?.workspacePath ? (
        <Card title={data.workspaceName ?? 'Workspace'} description={data.workspacePath}>
          {chosen ? (
            <SessionHealthBody row={chosen} detailData={detailData} />
          ) : (
            <EmptyHint />
          )}
        </Card>
      ) : agentsViewReady ? (
        <Callout tone="neutral" title="No workspace">
          <Text>Open a workspace to see AgentsView session health for its folder.</Text>
        </Callout>
      ) : null}

      {agentsViewReady && data && data.sessions.length > 1 ? (
        <Box>
          <Text weight="medium">Recent sessions</Text>
          <List label="Sessions in this folder">
            {data.sessions.map((row) => (
              <ListItem
                key={row.id}
                title={row.displayName}
                description={`${row.agent} · grade ${row.healthGrade} · ${row.outcome}`}
                icon="agent"
                current={row.id === chosen?.id}
                onPress={() => selectSession(row)}
              />
            ))}
          </List>
        </Box>
      ) : null}

      {data?.refreshedAt ? (
        <Text muted size="xs">
          Updated <RelativeTime at={data.refreshedAt} />
        </Text>
      ) : null}
    </Stack>
  )
}

function EmptyHint() {
  return (
    <Stack gap="xs">
      <Text>No AgentsView session matches this workspace path in the configured window.</Text>
      <Text muted size="sm">
        Confirm the daemon is running (`agentsview daemon status`) and that transcripts are indexed
        for this folder.
      </Text>
    </Stack>
  )
}