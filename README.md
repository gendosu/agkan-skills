# agkan-skills

A comprehensive skill collection for task management workflows using the agkan CLI tool with Claude Code.

## Overview

The agkan-skills plugin provides eight powerful skills for managing development workflows with agkan, a SQLite-based task management tool optimized for AI agent collaboration. These skills enable efficient task planning, execution, and progress tracking through a structured kanban workflow.

## Features

- **Task Management**: Create, list, update, and organize tasks with hierarchical relationships
- **Planning Workflows**: Review and assess backlog tasks for decomposition and readiness
- **Task Execution**: Pick priority tasks, implement them, and create pull requests
- **Blocking Relationships**: Define task dependencies and blocking relationships
- **Metadata Support**: Attach priority levels and custom metadata to tasks
- **JSON Output**: Machine-readable output for programmatic task processing

## Skills

### 1. agkan

The core skill for managing tasks using the agkan CLI tool.

**Use Cases:**
- Creating, listing, and updating tasks
- Managing task hierarchies (parent-child relationships)
- Setting task status (backlog → ready → in_progress → review → done → closed)
- Managing tags and blocking relationships
- Tracking project progress with kanban board

**Key Commands:**
```bash
# Task operations
agkan task add "Title" "Body"
agkan task list --status ready
agkan task update <id> status in_progress
agkan task get <id> --json

# Tags and metadata
agkan task tag add "feature"
agkan task meta set <id> priority high
```

### 2. agkan-planning

Review backlog tasks to assess decomposition, implementation readiness, and priority ordering before development begins.

**Use Cases:**
- Reviewing backlog tasks for clarity and completeness
- Determining if tasks need to be decomposed into smaller units
- Moving ready tasks to the "ready" status
- Tagging tasks that should be deferred ("いつかやる")
- Investigating code to understand task requirements

**Typical Flow:**
1. Fetch all backlog tasks
2. For each task:
   - Confirm the content is clear (investigate code if needed)
   - Ask the user about unresolved requirements, then resume the same task with their answer; the parent handles questions from sub-agents
   - Assess if decomposition is needed (1 task = 1 PR = 1 feature)
   - Move to "ready" status if implementation is clear once any blockers are resolved
   - Tag with "いつかやる" if deferrable; an unanswered question alone is not a reason to defer

### 3. agkan-run

Pick the highest-priority eligible "ready" task, implement it, create a pull request, and move it to "review".

**Use Cases:**
- Selecting the next highest-priority task from the ready queue
- Starting a development session with a single focused task
- Following a structured execution workflow

**Priority Criteria:**
1. Importance level (high → medium → low)
2. Tag priority (bug → security → improvement → test → performance → refactor → docs)
3. Child tasks and blockers are prioritized

**Typical Flow:**
1. Fetch all ready tasks
2. Evaluate priority using importance and tag hierarchy
3. Select the highest-priority task with no unfinished blockers or with all unfinished blockers in "review"
4. Delegate implementation to a sub-agent following agkan-subtask
5. Check the resulting status and continue with the next eligible task

### 4. agkan-subtask

Implement a selected task in isolation, handle in_progress status updates, branch creation, implementation, PR creation, and completion.

**Use Cases:**
- Implementing a specific selected task
- Managing the complete development lifecycle (branch creation to PR)
- Handling code changes, commits, and pull request creation
- Updating task status through the development workflow

**Important:**
- This skill is not directly invokable by users
- Used internally by agkan-run skill
- Expects a task to be pre-selected

**Typical Flow:**
1. Update task status to "in_progress"
2. Resume the recorded branch, recover it by task ID, or create one. Check stacking before recovering or creating an unrecorded branch.
3. Implement and verify the task before committing
4. Reuse an existing open PR or create one, and record verification evidence
5. Update completed checklist items and review the full PR diff
6. Update task status to "review"

### 5. agkan-run-direct

Pick the highest priority "ready" task, implement it directly on its task branch without a PR, and mark it as done.

**Use Cases:**
- Selecting the next highest-priority task from the ready queue
- Starting a development session with direct implementation (no PR workflow)
- Following a structured execution workflow without PR management

**Priority Criteria:**
1. Importance level (high → medium → low)
2. Tag priority (bug → security → improvement → test → performance → refactor → docs)
3. Child tasks and blockers are prioritized

**Typical Flow:**
1. Pull latest changes
2. Fetch all ready tasks
3. Evaluate priority using importance and tag hierarchy
4. Select the highest-priority task and update status to in_progress
5. Delegate implementation to a sub-agent (agkan-subtask-direct)
6. Mark the task as done

### 6. agkan-subtask-direct

Implement a selected task directly on its task branch without a PR and mark it as complete.

**Use Cases:**
- Implementing a specific selected task without PR workflow
- Committing changes directly to the task branch
- Updating task status to done after implementation

**Important:**
- This skill is not directly invokable by users
- Used internally by agkan-run-direct skill
- Expects a task to be pre-selected

**Typical Flow:**
1. Resume the recorded branch, recover it by task ID, or create one
2. Implement and verify the task before committing
3. Commit and push the changes, record verification in the task body, and review the full task diff
4. Update task status to "done"

### 7. agkan-review

Check tasks with "review" status against GitHub PR status and automatically move them to done or closed.

**Use Cases:**
- Reviewing PR merge/close status for tasks awaiting review
- Automatically updating task status based on PR outcome
- Batch processing of multiple review tasks

**Typical Flow:**
1. Fetch all review tasks
2. For each task, extract PR URL from the task body
3. Check PR status via GitHub CLI
4. Move to "done" if PR is merged, "closed" if PR is closed without merge

### 8. agkan-planning-subtask

Review a single backlog task to assess decomposition, implementation readiness, and priority ordering.

**Use Cases:**
- Reviewing a single backlog task for clarity and completeness
- Determining if a task needs to be decomposed into smaller units
- Moving a ready task to the "ready" status
- Tagging tasks that should be deferred

**Important:**
- This skill is not directly invokable by users
- Used internally by agkan-planning skill
- Expects a task to be pre-selected

**Typical Flow:**
1. Review task content and supplement with investigation results; return unresolved user decisions to the parent to ask and resume with the answer
2. Decide if task decomposition is needed (1 task = 1 PR = 1 feature)
3. Move to "ready" status if implementation is clear once any blockers are resolved
4. Tag with "will-do-later" if deferrable; do not apply it merely while awaiting an answer, and remove it when moving to "ready"

### 9. release

Automate the full release process: version bumping, CHANGELOG update, tagging, pushing, and optional npm publish.

**Use Cases:**
- Performing a versioned release of the project
- Automating version bump, git tag, and push in one workflow
- Generating release notes and updating CHANGELOG
- Triggering npm publish as the final deploy step

**Version Types:**
- **patch**: Bug fixes and backward-compatible improvements
- **minor**: New backward-compatible features
- **major**: Breaking changes

**Typical Flow:**
1. Determine version bump type (patch/minor/major)
2. Run tests and build to verify project health
3. Update CHANGELOG.md (move Unreleased to versioned section)
4. Run `npm version <type> --no-git-tag-version` to bump `package.json`
5. Commit `package.json` and `CHANGELOG.md`
6. Create annotated git tag (`v1.2.0`)
7. Push commits and tags to origin
8. Optionally run `npm publish`

## Installation

### Add Marketplace

First, add the gendosu marketplace to your Claude Code:

```bash
/plugin marketplace add gendosu/gendosu-claude-plugins
```

### Install Plugin

Install the agkan-skills plugin:

```bash
/plugin install agkan-skills@gendosu-claude-plugins
```

Alternatively, if the marketplace is already added:

```bash
/plugin install agkan-skills
```

### Install for agy (Antigravity CLI)

This repository is also an agy (Antigravity CLI) plugin. Clone it and install the clone directory:

```bash
git clone https://github.com/gendosu/agkan-skills.git
agy plugin install ./agkan-skills
```

This registers all skills and the `agkan-env-guard` hook in one step. If you previously copied skills by hand into `~/.agents/skills/agkan*`, delete those copies — otherwise they are registered twice alongside the plugin.

### Environment guard (`agkan-env-guard`)

The plugin ships a `PreToolUse` hook (`hooks/env-guard.mjs`) that denies shell commands which would print the whole environment to the model, such as `env`, `printenv`, `env | grep`, `export -p`, `declare -x`, bare `set`, reads of `/proc/*/environ`, `node -e` scripts that dump `process.env`, and `python -c` scripts that dump `os.environ` — also when hidden inside `$(...)`, backticks, `eval`, or `sh -c`. Per-variable access such as `printenv NAME`, `echo $NAME`, `env FOO=1 cmd`, and `#!/usr/bin/env node` follows the usual permission flow. When a command is denied, the reason returned to the agent tells it to read individual variables with `printenv NAME` instead. Requires `node` on `PATH`.

- **agy (Antigravity CLI)** reads the root `hooks.json` for the installed plugin. The hook returns `{"decision":"ask"}` for ordinary commands to preserve agy’s permission flow.
- **Claude Code** reads `hooks/hooks.json` when the plugin is enabled.
- **Codex CLI** reads `hooks/hooks.json` from the enabled plugin. Install it through a local or configured marketplace, then review and trust the bundled hook in `/hooks`. [Codex marketplace setup](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli)
- **Grok Build (Terminal UI)** reads `hooks/hooks.json` from the enabled plugin. Run `grok plugin install ./agkan-skills`, review and trust the plugin, then check the hook in `/hooks`.

Run the guard's tests with:

```bash
node --test hooks/env-guard.test.mjs
```

## Usage

### Basic Task Management

List all ready tasks:
```bash
/agkan list --status ready
```

Create a new task:
```bash
/agkan add "Implement user authentication" "Add login page and authentication flow"
```

Update task status:
```bash
/agkan update 1 status in_progress
```

### Planning Session

Review and plan backlog tasks:
```
Please use agkan-planning skill to review our backlog tasks and prepare them for implementation.
```

### Execution Session

Start a development session with the highest priority task:
```
Start execution session - pick the highest priority ready task, implement it, and create a PR.
```

### Task Details

Get detailed information about a task:
```bash
/agkan get 1 --json
```

View task hierarchy:
```bash
/agkan list --tree
```

## Status Workflow

Tasks progress through the following states:

| Status | Description | Next |
|--------|-------------|------|
| `icebox` | Parked ideas not yet ready for planning | `backlog` |
| `backlog` | Initial state for new unreviewed tasks | `ready` or `closed` |
| `ready` | Task is clear and ready for implementation | `in_progress` |
| `in_progress` | Actively being developed | `review` |
| `review` | PR created, awaiting review and merge | `done` |
| `done` | Completed and merged | `closed` (optional) |
| `closed` | Archived/completed | - |

## Tag Priority

Tags help categorize and prioritize tasks. When multiple tasks have the same importance level, use these tag priorities:

| Priority | Tag | Use Case |
|----------|-----|----------|
| 1 | `bug` | Critical bug fixes |
| 2 | `security` | Security issues |
| 3 | `improvement` | Feature improvements |
| 4 | `test` | Testing and test coverage |
| 5 | `performance` | Performance optimization |
| 6 | `refactor` | Code refactoring |
| 7 | `docs` | Documentation |

## Configuration

Configure agkan database path using `.agkan.yml` in your project root:

```yaml
path: ./.agkan/data.db
```

Or set the environment variable:

```bash
export AGENT_KANBAN_DB_PATH=/custom/path/data.db
```

## Project Structure

```
agkan-skills/
├── .claude-plugin/
│   └── plugin.json           # Claude Code plugin configuration
├── plugin.json               # agy plugin manifest
├── hooks.json                # agy lifecycle hooks (agkan-env-guard)
├── hooks/
│   ├── env-guard.mjs         # PreToolUse hook denying environment dumps
│   ├── env-guard.test.mjs    # Hook tests (node --test)
│   └── hooks.json           # Claude Code, Codex CLI, and Grok Build Terminal UI hooks
├── skills/
│   ├── agkan/
│   │   └── SKILL.md          # Core task management skill
│   ├── agkan-add/
│   │   └── SKILL.md          # Task creation skill
│   ├── agkan-icebox/
│   │   └── SKILL.md          # Icebox review workflow skill
│   ├── agkan-icebox-subtask/
│   │   └── SKILL.md          # Single icebox task review skill
│   ├── agkan-planning/
│   │   └── SKILL.md          # Planning workflow skill
│   ├── agkan-planning-subtask/
│   │   └── SKILL.md          # Single task planning skill
│   ├── agkan-run/
│   │   └── SKILL.md          # Task execution skill (with PR)
│   ├── agkan-run-direct/
│   │   └── SKILL.md          # Task execution skill (direct, no PR)
│   ├── agkan-subtask/
│   │   └── SKILL.md          # Subtask implementation skill (with PR)
│   ├── agkan-subtask-direct/
│   │   └── SKILL.md          # Subtask implementation skill (direct, no PR)
│   ├── agkan-review/
│   │   └── SKILL.md          # PR review status checking skill
│   └── release/
│       └── SKILL.md          # Release management skill
├── README.md                 # This file (English)
├── README.ja.md              # Japanese documentation
├── CHANGELOG.md              # Version history
└── LICENSE                   # MIT License
```

## Documentation

- [Japanese Documentation](./README.ja.md) - 日本語ドキュメント
- [Changelog](./CHANGELOG.md) - Version history and changes

## License

MIT License - See [LICENSE](./LICENSE) for details

## Author

**Gendosu**

## Repository

https://github.com/gendosu/gendosu-claude-plugins

## Version

0.5.0
