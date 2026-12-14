# AgentsView Session Health (Orca plugin)

Shows [AgentsView session intelligence](https://www.agentsview.io/docs/session-intelligence/) for the **focused workspace folder** inside Orca:

- **Status bar** chip with the latest matching session grade (`Health A`, `Health D`, …)
- **Sidebar panel** with score, penalties, friction findings and session picker
- **Shortcuts**
  - `Mod+Shift+H` — open the Session Health panel
  - `Mod+Alt+H` — open the primary matching session in your default browser

If AgentsView is missing, the panel shows **Check installation** and a link to the [official local install guide](https://www.agentsview.io/docs/quickstart/).

## Requirements

- Orca `>=1.4.248` with plugin support
- [AgentsView](https://www.agentsview.io/) installed locally (`agentsview` on `PATH`)
- Daemon running (`agentsview daemon start` or the desktop app)

## Install (public)

Listed in the [Orca plugin directory](https://orca.dev/plugins/iramluism/agentsview-session-health) (community · unreviewed; indexed automatically from the `orca-plugin` topic and `v*` tags).

```bash
orca plugin install iramluism/agentsview-session-health --json
# first install of a code plugin: add --approve <fingerprint> from the prompt
```

Or from Git:

```bash
orca plugin install https://github.com/iramluism/agentsview-session-health --json
```

Requires [AgentsView](https://www.agentsview.io/docs/quickstart/) on the same machine.

## Distribution (maintainers)

### 1. Development folder (one machine)

```bash
orca plugin dev load ~/.orca/plugins/agentsview-session-health --json
# first time only: add --approve <fingerprint> from the error output
```

Orca watches the folder and reloads on save. Good for the owner or a pilot.

### 2. Git URL (team / other PCs)

1. Push this directory to a Git repo (GitHub, Bitbucket, etc.).
2. On each Orca host:

```bash
orca plugin install https://github.com/<owner>/agentsview-session-health --json
# or: orca plugin install git@github.com:<owner>/agentsview-session-health.git --json
# code plugins need: --approve <fingerprint>
```

3. Updates:

```bash
orca plugin update local.agentsview-session-health --json
```

The installed plugin key is `local.agentsview-session-health` when installed from a folder; from a Git repo it becomes `<owner>.agentsview-session-health`.

### 3. Private catalog (optional)

For a shared team catalog, add the repo once:

```bash
orca plugin catalog add https://github.com/<owner>/agentsview-session-health --json
```

Then install by catalog id:

```bash
orca plugin install <owner>.agentsview-session-health --json
```

### 4. What this plugin does *not* do

- It does **not** install AgentsView for you (Orca plugins run code, they are not system package managers).
- It detects a missing CLI and points users to [Quick Start](https://www.agentsview.io/docs/quickstart/).

Release: bump `version` in `orca-plugin.json`, commit, `git tag vX.Y.Z && git push origin vX.Y.Z`. The directory picks up the new tag within about an hour.

## Development

```bash
orca plugin validate ~/.orca/plugins/agentsview-session-health --json
orca plugin test ~/.orca/plugins/agentsview-session-health --json
orca plugin dev load ~/.orca/plugins/agentsview-session-health --json
```

## Matching model

Orca does not expose the active chat's provider session id to plugins yet. This plugin therefore:

1. Reads the focused workspace path via `workspace.readContext` + `workspace.list`
2. Lists recent AgentsView sessions and keeps those whose `cwd` equals (or is under) that path
3. Treats the newest / still-active session as **primary**

Session list includes **one-shot** sessions (Orca worker handoffs often have a single user message). If several agents share one folder (bot homes, CLAUDIA worktrees), use the **Recent sessions** list in the panel to pick the right one before opening AgentsView.

On a **bot home** folder (e.g. `~/.orca/bots/backy`), matching sessions use that folder as `cwd` — typically the bot chat that took over a workspace, not the worker in `~/orca/workspaces/…`. Focus the issue worktree to see the worker session in Health.

## Settings

Under **Settings → Plugins → AgentsView Session Health**:

- **Refresh interval (seconds)** — default `60`
- **Session window (days)** — default `7`