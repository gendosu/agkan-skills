# Changelog

All notable changes to the agkan-skills plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.23.0] - 2026-12-23

### Added

- **agkan-subtask / agkan-subtask-direct**: Recover an interrupted task by finding its existing branch by task ID, and in `agkan-subtask` its open PR by head branch, instead of creating duplicates. If a lookup fails or finds several candidates, the task stays `in_progress` (#113)

### Changed

- **agkan-subtask / agkan-subtask-direct**: Require verification evidence before completion, recorded in the PR body (`agkan-subtask`) or the task body (`agkan-subtask-direct`). If a required check cannot be run, the task stays `in_progress` (#113)
- **agkan-subtask / agkan-subtask-direct**: Review every commit of the task, including those from earlier sessions. Major findings must be fixed or have a recorded reason, and fixes are re-reviewed at most twice (#113)

### Fixed

- **agkan-run-direct**: Do not mark a task `done` just because a commit exists. All completion conditions in `agkan-subtask-direct` must be met (#113)
- **agkan-subtask**: Resume a task branch that has no commits of its own after the base branch has moved forward (#113)

## [0.22.0] - 2026-12-23

### Added

- **env-guard**: Bundle the environment guard for Claude Code, Codex CLI, and Grok Build Terminal UI while preserving Antigravity CLI support. The guard blocks shell commands that print the whole environment. Codex CLI and Grok Build require you to trust the hook or plugin after installation (#111)

### Changed

- **agkan-run**: Select ready tasks whose unfinished blockers are all in `review`, so they can be stacked on the blockers' open PRs (#110)

### Fixed

- **agkan-run**: Delegate to the full `agkan-subtask` workflow so checklist updates, stack base resolution, and self-review are handled before a task moves to `review` (#110)
- **agkan-run / agkan-subtask**: Treat `closed` blockers as resolved, so tasks they blocked can be selected (#110)

## [0.21.3] - 2026-12-21

### Changed

- Exclude agkan task IDs from GitHub PR and issue titles, bodies, and comments.

## [0.21.2] - 2026-12-04

### Changed

- **agkan**: 文章中のタスク参照を `agkan#<id>` に統一し、GitHub の PR・Issue 番号との混同を防ぐ

## [0.21.1] - 2026-10-27

### Fixed

- **agkan-planning / agkan-planning-subtask**: Ask the user about unresolved requirements during planning and resume the same task after receiving an answer, rather than classifying unanswered questions as Deferral. Clarify how sub-agents hand questions to the parent and how to ask directly in conversation when Codex's question tools are unavailable. Remove the `will-do-later` tag when moving a task to Ready

## [0.21.0] - 2026-10-16

### Added

- **agkan-subtask**: When predecessor tasks are in `review` with open PRs and form a single chain, create the dependent task's branch from its predecessor's PR branch and stack the new PR on top. This allows batch runs to proceed without waiting for predecessor PRs to merge. If the predecessors do not form a chain or automatic branch deletion after merge is disabled in the repository, record the reason and wait in `in_progress`
- **agkan-planning-subtask**: Register dependencies between multiple predecessors so they form a single chain, allowing dependent tasks to stack their PRs on predecessor PRs. Do not create tasks whose only purpose is verification after a predecessor merges; move their checklist items into the predecessor task and close them

### Fixed

- **agkan-review**: Wait for predecessor PRs to merge before marking a stacked PR's task as `done` when that PR has merged into its predecessor's branch but has not yet reached the default branch

## [0.20.1] - 2026-10-08

### Changed

- **agkan-run / agkan-subtask**: Always create the initial PR as a draft, regardless of how much implementation remains, and mark it ready for review when the task moves to `review`. This removes the ambiguous criteria that allowed the draft stage to be skipped (#103)

## [0.20.0] - 2026-09-22

### Changed

- Make task management workflows agent-independent by using the execution environment's capabilities for questions, delegation, planning, and skill references. Execute the same procedure in the current agent when delegation is unavailable
- Inherit the current model when none is specified, and clarify when to stop or skip if an explicitly requested model is unavailable. Apply effort through a supported runtime setting or as instructions about task thoroughness
- Make review procedures independent of specific models, and have `agkan-run` report skipped tasks and end when no executable ready tasks remain

## [0.19.3] - 2026-09-17

### Fixed

- **agkan-run / agkan-subtask**: Clarify that the end-of-task flow stops at `review` and never waits for the PR to merge or marks the task `done` — the previous wording ("do not mark task as done before PR is merged") could be read as "wait for the merge in this session, then mark done"; the `review` → `done` transition is `agkan-review`'s job in a separate session

## [0.19.2] - 2026-09-08

### Fixed

- **agkan**: Correct SKILL.md CLI reference against agkan 3.22.0 — fix documented commands that error or do not exist (`task find --status todo,...`, `agkan skill path agkan-review`), correct `task get --json` / `task list --json` schemas, document task-level model/effort fields, list all `.agkan.yml` keys, and add options shipped since the docs were written (`--tag`, `--model-planning`/`--model-run`/`--effort-planning`/`--effort-run`, `--dry-run`, `comment update`)

## [0.19.1] - 2026-09-08

### Fixed

- **agkan-run**: Launch the implementation sub-agent with the task's own run model / run effort (`model_run` / `effort_run` from `agkan task get --json`) instead of only the `models.run.*` session defaults; a task whose run model is not a Claude alias the Task tool accepts (codex / agy catalog models) is reverted to `ready` and skipped with a message to run it from agkan board
- **agkan**: Document the `model_planning` / `model_run` / `effort_planning` / `effort_run` task fields of `task get --json` and the `--model-run` / `--effort-run` update options

## [0.19.0] - 2026-09-06

### Added

- Package the repository as an agy (Antigravity CLI) plugin: `plugin.json` and `hooks.json` at the repository root so `agy plugin install <clone dir>` registers all skills in one step
- **agkan-env-guard**: `PreToolUse` hook (`hooks/env-guard.mjs`) that denies `run_command` calls dumping the whole environment (`env`, `printenv`, `env | grep`, `export -p`, `declare -x`/`-p`, bare `set`, `/proc/*/environ`, `node -e` with whole `process.env`, `python -c` with whole `os.environ`, including inside `$(...)`/backticks/`eval`/`sh -c`) while allowing per-variable access such as `printenv NAME`; non-matching commands are answered with `decision: "ask"` (agy treats a bare `{}` as a deny); covered by `hooks/env-guard.test.mjs` (`node --test`)

### Changed

- **agkan-run**, **agkan-subtask**: Create the PR as a draft when implementation is still remaining at PR-creation time, and mark it ready for review (`gh pr ready`) when the task advances to `review`; a task left `in_progress` keeps its draft PR

## [0.18.1] - 2026-07-26

### Fixed

- **agkan-run**, **agkan-run-direct**, **dashboard**: Read task priority from the native `priority` field instead of `metadata` — priority ordering was never actually working
- **agkan**: Correct JSON schema docs in SKILL.md to match agkan 3.19.0's actual response fields
- Drop dead `.claude/rules/model-guidance.md` citations from shipped skills — the plugin only distributes `./skills/`, so those pointers were dead links for plugin consumers

### Changed

- **agkan-run**, **agkan-run-direct**, **agkan-subtask**, **agkan-subtask-direct**: Remove overtrigger-prone MANDATORY/CRITICAL/forbidden phrasing, add xhigh/max effort tiers, raise default effort to high, dedupe repeated text, and split the previously-conflated `models.run.*` / `models.review.*` config keys so each skill reads the key that matches its actual usage
- **agkan-planning**, **agkan-planning-subtask**, **agkan-icebox**: Scope-based Explore-subagent delegation guidance instead of an unconditional recommendation, xhigh/max effort tiers, and softened MANDATORY/STRICT phrasing

### Documentation

- Add `.claude/rules/model-guidance.md` as a single source of truth for Fable 5 / Opus 5 / Sonnet 5 behavioral differences
- Translate `model-guidance.md` and remaining Japanese skill content to English

## [0.18.0] - 2026-07-22

### Added

- **agkan-icebox**: Apply config-driven model and effort to sub agent invocation
- **agkan-subtask**: Apply config-driven model and effort to self-review sub agent
- **agkan-planning-subtask**: Apply config-driven model and effort to Explore sub agent

### Changed

- **agkan-subtask**, **agkan-subtask-direct**: Remove dependency on the `superpowers` plugin — self-review now uses a `general-purpose` sub-agent instead of `superpowers:code-reviewer`

## [0.17.4] - 2026-07-01

### Fixed

- **agkan-review**: Use `--json` for `meta get` to fix PR URL fallback parsing

## [0.17.3] - 2026-06-30

### Fixed

- **agkan-planning-subtask**: Move ready status update after self-review to ensure correct order

## [0.17.2] - 2026-06-18

### Documentation

- **agkan**: Document `agkan context` command and deprecate `agent-guide --hook`
- **agkan**: Add archive/unarchive commands to SKILL.md
- **agkan**: Add `agkan config get` command to Configuration section

## [0.17.1] - 2026-06-18

### Fixed

- **agkan-review**: Replace `grep -oP` with `sed` for macOS BSD grep compatibility

### Documentation

- **agkan**: Update Priority section to use native `--priority` flag instead of meta

## [0.17.0] - 2026-06-15

### Added

- **agkan-planning**, **agkan-run**, **agkan-run-direct**: Add config-driven model and effort selection via `agkan config get`

### Fixed

- **agkan-planning**, **agkan-run**, **agkan-run-direct**: Clarify placeholder substitution for `RUN_MODEL` and `RUN_EFFORT`
- **agkan-planning**, **agkan-run**, **agkan-run-direct**: Fallback to empty JSON when `agkan config get` fails

## [0.16.1] - 2026-06-09

### Fixed

- **agkan-subtask-direct**: Fix outdated 'metadata' comment to reflect branch as a first-class column

## [0.16.0] - 2026-05-25

### Added

- **agkan-subtask**, **agkan-subtask-direct**: Add checkbox update step to mark task as in_progress on the kanban board

### Fixed

- **agkan-subtask**: Correct step range references after checkbox step insertion

## [0.15.1] - 2026-05-18

### Fixed

- **agkan-review**: Fix jq error by using `.tasks[]` instead of `.[]`

## [0.15.0] - 2026-05-17

### Added

- **agkan-review**: Bundle workflow into `review.sh` script for allowlist registration to reduce permission prompts

## [0.14.0] - 2026-05-17

### Changed

- **agkan**, **agkan-add**, **agkan-run**, **agkan-subtask**, **agkan-subtask-direct**: Adopt agkan's first-class `branch` column for storing branch names — `task add/update --branch`, `.task.branch` reads, and removal of body/metadata branch storage

## [0.13.5] - 2026-05-07

### Fixed

- **agkan-subtask-direct**: Add MANDATORY commit guard and recovery to prevent skipping commits

## [0.13.4] - 2026-05-02

### Fixed

- **agkan-run**, **agkan-subtask**: Narrow guard condition and enforce PR creation to prevent invalid status transitions

## [0.13.3] - 2026-04-29

### Changed

- **agkan**: Add `task copy` command documentation with usage examples and options

## [0.13.2] - 2026-04-29

### Fixed

- **agkan-review**: Add explicit guard conditions to prevent review status transition when user confirmation is required

## [0.13.1] - 2026-04-27

### Fixed

- **agkan-subtask-direct**, **agkan-subtask**: Add explicit guard conditions to prevent invalid transitions to `done` or `review` status without a commit

## [0.13.0] - 2026-04-20

### Added

- **agkan-run**, **agkan-run-direct**: Treat `will-do-later` tagged tasks as executable when in `ready` status — `ready` status is the authoritative signal for executability regardless of the tag

### Fixed

- **agkan-planning-subtask**: Prevent moving tasks to `ready` status when unresolved questions exist

## [0.12.0] - 2026-04-16

### Added

- **agkan-subtask**, **agkan-subtask-direct**: Add self-review step using `superpowers:code-reviewer` sub-agent before final status update — catches critical issues in the same session before marking a task done or ready for review

### Fixed

- **agkan-run-direct**: Use `Skill()` tool invocation instead of SKILL.md file path in sub-agent prompt — fixes incorrect path resolution that pointed to global cache

### Removed

- Remove deprecated `execute-*` prefix skills from `./skills` directory (already deprecated in previous releases)

## [0.11.0] - 2026-04-14

### Added

- **agkan-planning-subtask**: Add blocking relationship setup step using `agkan task block add` for both directions (blocks/blocked-by) during planning
- **agkan-planning-subtask**: Allow tasks to move to Ready even when blocked — planning completeness (single PR scope, clear implementation approach) is the deciding factor, not whether blockers are resolved

### Changed

- **agkan-planning-subtask**: Remove "dependent tasks not completed" from deferral criteria — blocked tasks no longer stay in Backlog solely due to unresolved blockers

## [0.10.6] - 2026-04-13

### Fixed

- **agkan-planning-subtask**: Separate blocker handling from `will-do-later` deferral — tasks with blockers now stay in Backlog without a tag; the `will-do-later` tag is reserved for intentional deferral beyond the current cycle

## [0.10.5] - 2026-04-13

### Documentation

- **agkan-add**: Add blocking dependency setup step using `agkan task block add`

## [0.10.4] - 2026-04-04

### Fixed

- **agkan**, **agkan-icebox**, **agkan-review**, **agkan-subtask**, **agkan-run**, **agkan-planning-subtask**: Correct `--status` flag syntax in task update commands

### Documentation

- **agkan**: Add `task find --status` option to SKILL.md
- **agkan**: Add `board` subcommand details to SKILL.md

## [0.10.3] - 2026-04-03

### Documentation

- **agkan**: Add task copy command to SKILL.md

## [0.10.2] - 2026-03-30

### Fixed

- **agkan-subtask-direct**: Add branch metadata check step; checkout pre-assigned branch from `agkan task meta get <id> branch` before implementation and push to it after commit
- **agkan-subtask**: Check task metadata (`agkan task meta get <id> branch`) as primary branch source before falling back to body `Branch:` label parsing
- **agkan-subtask**, **agkan-run**: Keep tasks `in_progress` on critical errors instead of moving to review/done
- **agkan-planning-subtask**: Enforce body update step to preserve task body content

## [0.10.1] - 2026-03-27

### Fixed

- **agkan-planning-subtask**, **agkan-icebox-subtask**, **agkan-subtask**, **agkan-run**, **execute-subtask**, **execute-planning-subtask**, **execute-icebox-subtask**: Fix newline escaping issue when updating task body. Use `--file` option with a tmp file instead of inline body argument to preserve multiline formatting

## [0.10.0] - 2026-03-25

### Added

- **agkan-review**: Add summary display at end of review session
- **agkan-review**: Add comment step when updating task status to done/closed
- **agkan-review**: Add metadata `pr` key as fallback for PR URL lookup

### Documentation

- **agkan**: Add export/import commands to SKILL.md

## [0.9.1] - 2026-03-22

### Changed

- **agkan-subtask-direct**: Move TSC check and task-done update into sub-agent

### Documentation

- Remove language-specific content from skill files

## [0.9.0] - 2026-03-21

### Added

- **agkan-subtask / agkan-run**: Call `agkan task meta set` to store branch and PR URL as task metadata after creation

## [0.8.3] - 2026-03-20

### Fixed

- **agkan-subtask**: Create new branch from remote default branch instead of local

## [0.8.2] - 2026-03-20

### Added

- **agkan task get**: Include comments in JSON schema output

### Fixed

- **agkan-run**: Embed agkan-subtask workflow steps directly in sub-agent prompt

## [0.8.1] - 2026-03-20

### Documentation

- **agkan-add**: Replace `$'...'` shell escaping with `--file` option for multi-line task bodies

## [0.8.0] - 2026-03-19

### Added

- **agkan-run**: Inspect task body for existing Branch/PR before sub-agent launch
- **agkan-subtask**: Check for existing Branch/PR before creating new branch

### Fixed

- **agkan-run / agkan-subtask**: Use dynamic default branch instead of hardcoded value

### Documentation

- **agkan**: Add Body Conventions section for Branch/PR labels
- Add skills-sync rules for `.claude/skills` and `./skills` directories

## [0.7.2] - 2026-03-18

### Added

- Add `.gitignore` to exclude `.agkan.yml` from version control

## [0.7.1] - 2026-03-18

### Removed

- **release**: Remove release skill (moved to project-local skills)

## [0.7.0] - 2026-03-18

### Added

- **agkan-add**: Add `--priority` flag support for task creation

### Fixed

- **agkan-subtask-direct**: Replace `git add -A` with explicit file staging to prevent accidental commits
- **agkan-planning-subtask**: Add blocker check command (`agkan task block list`) in Step 3 before moving to Ready

### Documentation

- **agkan-run**: Clarify Step 8 trigger and merge Step 9 into Step 8
- **agkan-planning-subtask**: Add STRICT PROHIBITION section; fix command syntax
- **agkan-planning**: Add implementation constraint warning to sub-agent prompt

## [0.6.3] - 2026-03-18

### Fixed

- **agkan-run**: Stash uncommitted changes before switching to main; verify task status after sub-agent completes
- **agkan-subtask**: Make status→review step mandatory with verification

## [0.6.2] - 2026-03-13

### Documentation

- **agkan-run**: Add loop structure diagram and interruption handling guidance

## [0.6.1] - 2026-03-13

### Documentation

- Remove worktree references from execute-subtask skill documentation

## [0.6.0] - 2026-03-13

### Added

- **release**: New skill for automated release management (version bump, CHANGELOG, tagging, push, npm publish)
- **agkan-run / agkan-run-direct**: Add `critical` priority support in task selection
- **agkan-subtask-direct**: Add `in_progress` status update step before implementation

### Changed

- **agkan-subtask**: Restore `context: fork` metadata and update workflow for bidirectional sync
- **agkan-subtask / deprecated skills**: Add English translations for all skill files

### Fixed

- **agkan-add**: Use `--priority` flag instead of `meta set` for priority setting
- **agkan-planning-subtask**: Use `--priority` flag for priority setting
- **agkan-subtask**: Use explicit file staging instead of `git add -A`
- **agkan-icebox**: Add re-fetch logic in step 3

### Documentation

- Add `--priority` filter and `--sort priority` options to agkan/SKILL.md
- Add task purge command to agkan/SKILL.md Quick Reference
- Add `$'...'` syntax guidance for newlines in agkan-add body
- Add English translation of CLAUDE.md
- Document release skill in README

## [0.5.0] - 2026-03-09

### Added

- **agkan-add**: New skill name for `execute-add` (renamed with `agkan-` prefix)
- **agkan-icebox**: New skill name for `execute-icebox` (renamed with `agkan-` prefix)
- **agkan-icebox-subtask**: New skill name for `execute-icebox-subtask` (renamed with `agkan-` prefix)
- **agkan-planning**: New skill name for `execute-planning` (renamed with `agkan-` prefix)
- **agkan-planning-subtask**: New skill name for `execute-planning-subtask` (renamed with `agkan-` prefix)
- **agkan-run**: New skill name for `execute-task` (renamed from `execute-task` to `agkan-run`)
- **agkan-run-direct**: New skill name for `execute-task-direct` (renamed from `execute-task-direct` to `agkan-run-direct`)
- **agkan-subtask**: New skill name for `execute-subtask` (renamed with `agkan-` prefix)
- **agkan-subtask-direct**: New skill name for `execute-subtask-direct` (renamed with `agkan-` prefix)
- **agkan-review**: New skill name for `execute-review` (renamed with `agkan-` prefix)

### Deprecated

- **execute-add**: Deprecated in favor of `agkan-add`
- **execute-icebox**: Deprecated in favor of `agkan-icebox`
- **execute-icebox-subtask**: Deprecated in favor of `agkan-icebox-subtask`
- **execute-planning**: Deprecated in favor of `agkan-planning`
- **execute-planning-subtask**: Deprecated in favor of `agkan-planning-subtask`
- **execute-task**: Deprecated in favor of `agkan-run`
- **execute-task-direct**: Deprecated in favor of `agkan-run-direct`
- **execute-subtask**: Deprecated in favor of `agkan-subtask`
- **execute-subtask-direct**: Deprecated in favor of `agkan-subtask-direct`
- **execute-review**: Deprecated in favor of `agkan-review`

## [0.4.4] - 2026-03-09

### Fixed

- **execute-planning**: Re-fetch backlog task list after each task processing to pick up newly added tasks

## [0.4.3] - 2026-03-09

### Fixed

- **execute-task**: Re-fetch ready task list after each sub-agent completion to pick up newly added tasks
- **execute-task-direct**: Re-fetch ready task list after each sub-agent completion to pick up newly added tasks

## [0.4.2] - 2026-03-06

### Documentation

- **agkan**: Add `--all` flag to task list command (includes done/closed statuses)
- **agkan**: Add named option form for `task update` command (v1.6.0+)
- **agkan**: Add `--assignees` filter option to task list
- **agkan**: Add `agent-guide` command to Quick Reference section
- **execute-review**: Simplify PR URL recovery flow — skip task and prompt manual verification when URL is missing

## [0.4.1] - 2026-03-06

### Fixed

- **execute-review**: Clarified handling when PR URL is not found in task body
  - Added recovery flow: search GitHub for related PRs using task title
  - If candidates found, ask user to confirm via AskUserQuestion
  - If no candidates or user answers "none", ask user to input URL directly
  - Update task body with confirmed URL and continue processing

## [0.4.0] - 2026-03-06

### Added

- **execute-add**: New skill for creating backlog tasks
  - Collects title, body, tags, priority, and parent task, then creates it with agkan
- **dashboard**: New skill for checking overall task status and project health
  - Shows counts by status, in-progress tasks, and high-priority ready tasks
- **execute-icebox**: Added sub-agent delegation for single-task icebox review
- **execute-task / execute-task-direct**: Skip tasks tagged with `will-do-later`

### Changed

- Consolidated tag priority table into agkan/SKILL.md for unified reference

### Fixed

- **execute-planning-subtask**: Corrected Explore skill reference
- **execute-planning-subtask**: Added `--parent` option to task decomposition command
- **execute-planning-subtask**: Unified tag attach parameter to `<tag-id-or-name>`
- **execute-task / execute-task-direct**: Added blocker check step before in_progress update
- **execute-task / execute-task-direct**: Read priority from list JSON metadata instead of individual meta get command
- **execute-subtask**: Added git commit and push steps
- **execute-subtask-direct**: Clarified git add and push steps
- **execute-subtask**: Restored `context: fork` frontmatter explanation
- Clarified key-guidelines skill invocation in sub-agent prompts
- Clarified body append procedure to get existing content before update

### Documentation

- Added missing agkan v1.6.0 commands to agkan/SKILL.md
- Added `--assignees`, `--blocked-by`, `--blocks` options to agkan task examples
- Clarified priority setting timing in execute-planning-subtask and agkan skills
- Explained why SKILL.md path is used instead of Skill() for sub-agents

## [0.3.0] - 2026-03-05

### Added

- **execute-icebox**: New skill for reviewing icebox tasks and deciding whether to promote them to backlog or close them
  - Defines icebox as a holding area for unclear requirements, external blockers, or low-priority ideas
  - Provides structured workflow: promote to backlog / close / keep in icebox
- **execute-planning-subtask**: New skill for reviewing a single backlog task to assess decomposition and readiness
- **execute-task-direct**: New skill for implementing tasks directly without creating a branch or PR
- **execute-subtask-direct**: New skill for implementing subtasks directly without creating a branch or PR
- **execute-review**: New skill for checking review tasks against GitHub PR status to move them to done or closed

### Fixed

- **execute-task / execute-task-direct**: Replaced non-existent `importance field` with correct `priority` metadata reference (`agkan task meta get <id> priority`)
- **execute-task**: Corrected duplicate step number (1→2→3→1→4→5 → 1→2→3→4→5→6)
- **execute-subtask**: Corrected missing step 1 (workflow now starts at step 1 instead of step 2)

### Changed

- Updated agkan SKILL.md Typical Workflows to include icebox review workflow
- Updated README.md and README.ja.md to reflect version 0.3.0 and all 8 skills

## [0.2.1] - 2026-03-05

### Fixed

- **agkan**: Corrected tag management commands from `agkan task tag *` to `agkan tag *`
  - `agkan task tag add/list/delete/attach/detach/show` → `agkan tag add/list/delete/attach/detach/show`

## [0.1.0] - 2026-02-19

### Added

- **agkan**: Core skill for managing tasks using the agkan CLI tool
  - Create, list, update, and organize tasks with hierarchical relationships
  - Manage task status workflow (backlog → ready → in_progress → review → done → closed)
  - Support for tags, metadata, and blocking relationships
  - JSON output for programmatic task processing

- **execute-planning**: Planning workflow skill for backlog review and task preparation
  - Review backlog tasks for clarity and completeness
  - Assess task decomposition requirements
  - Move tasks to "ready" status when implementation is clear
  - Tag deferrable tasks with custom labels
  - Investigate code to understand task requirements

- **execute-task**: Task execution skill for picking and implementing priority tasks
  - Select highest-priority ready tasks automatically
  - Evaluate priority using importance level and tag hierarchy
  - Delegate implementation to subtask execution
  - Support for structured execution workflow

- **execute-subtask**: Subtask implementation skill for complete development lifecycle
  - Manage development workflow from branch creation to pull request
  - Update task status through the development lifecycle
  - Handle code implementation and commit management
  - Create and submit pull requests automatically

- **Plugin Infrastructure**
  - Plugin configuration and marketplace integration
  - Comprehensive English documentation (README.md)
  - Japanese documentation (README.ja.md)
  - MIT License
  - Project structure for plugin distribution

### Changed

- Converted local skills from `.claude/skills/` to distributable plugin format
- Reorganized skill files under `skills/` directory for marketplace deployment

### Security

- Automatic backup creation before task database updates

[0.1.0]: https://github.com/gendosu/gendosu-claude-plugins/releases/tag/agkan-skills-v0.1.0
