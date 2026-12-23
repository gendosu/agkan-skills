---
name: agkan-run
description: Use when starting a development session to pick the highest priority Todo task from agkan, implement it, create a pull request, and move it to review.
---

# agkan-run

## Overview

Standard workflow to pick the highest priority ready task from agkan, implement it, create a pull request, and move it to `review`.

This is a loop: after each task completes (including handling any interruptions), re-fetch the task list and continue unless explicitly told to stop.

---

## Agent Compatibility

Use the executing environment's available tools; these procedures apply across agents.
`Delegate(...)` below is pseudocode, not a tool name: map it to the available
sub-agent tool and supported arguments, using the indicated role and prompt. Wait
for completion before continuing. If delegation is unavailable or disallowed,
execute the same procedure in the current agent, preserving its scope and status checks.
An empty model means inherit the current model (omit the model override). Honor an
explicit model only when the environment supports it; never silently substitute a
different model. Check this before changing task status; if unsupported, report the
limitation and stop unless a later step defines a skip/recovery procedure.
Pass effort through a supported setting, or retain it as prompt-level thoroughness
guidance without claiming the runtime effort was changed.
Resolve referenced skills from the environment's skill catalog or this installation's
sibling directories. Pass a resolved accessible path or embed their instructions in
the sub-agent prompt; do not assume a `.claude/skills` installation.

## Workflow

### 0. Fetch Config

```bash
CONFIG=$(agkan config get --json 2>/dev/null || echo '{}')
RUN_MODEL=$(echo "$CONFIG" | jq -r '.config.models.run.model // empty')
RUN_EFFORT=$(echo "$CONFIG" | jq -r '.config.models.run.effort // "high"')
```

These are the session defaults. A task's own run model / run effort (`model_run` / `effort_run`, set per task) override them in Step 5b.

### 1. Update branch to latest

Before switching to the default branch, check for uncommitted changes:

```bash
git status --porcelain
```

If there are uncommitted changes, stash them first:

```bash
git stash push -m "agkan-run: stash before switching to default branch"
```

Then get the default branch name dynamically and update to latest:

```bash
DEFAULT_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@') && \
  [ -z "$DEFAULT_BRANCH" ] && DEFAULT_BRANCH=$(gh repo view --json defaultBranchRef -q '.defaultBranchRef.name' 2>/dev/null) && \
  git checkout "$DEFAULT_BRANCH" && git pull -p
```

### 2. Get ready tasks

```bash
agkan task list --status ready --json
```

### 3. Select the highest priority task

Evaluate tasks in descending order using the following criteria and select the top one:

**Skip tasks with `will-do-later` tag:**
Tasks with the `will-do-later` tag are intentionally postponed tasks. Skip them **unless** they are in `ready` status — a task promoted to `ready` is executable regardless of the tag.

Also skip any task whose ID was recorded as skipped in Step 5b or Step 7 earlier
in this session.

**Priority (read from the `priority` field in the list JSON response):**
```
Critical > High > Medium > Low
```

**Tags (refer to when priority is the same):**
```
bug > security > improvement > test > performance > refactor > docs
```

**If there are child tasks or blocker tasks**
Prioritize child tasks or blocker tasks that are themselves eligible ready tasks
(same importance and tag criteria apply). Apply Step 4 before selecting any task.

### 4. Check for blockers

```bash
BLOCKERS=$(agkan task block list <id> --json) &&
  jq -e 'all(.blockedBy[]; .status | IN("done", "closed", "review"))' <<< "$BLOCKERS"
```

The candidate passes this check when every blocker is `done`, `closed`, or
`review`, including when there are no blockers. Otherwise, skip the candidate and consider
the next eligible ready task. If the check fails to retrieve or parse the blockers,
report the error and skip the candidate.

When any blocker is in `review`, `agkan-subtask` Step 2 makes the final stacking
decision.

### 5. Update task to in_progress

```bash
agkan task update <id> status in_progress
```

### 5a. Inspect task for existing Branch/PR and run model/effort

Before launching the sub-agent, retrieve the task to get the branch, the task-level run model/effort, and check the body for a `PR:` label:

```bash
TASK=$(agkan task get <id> --json)
```

Extract:
- **Branch**: read from `.task.branch` (first-class column; `null` if not set)
- **PR**: parse the task body for a `PR: <URL>` label
- **Run model**: read from `.task.model_run` (first-class column; `null` if not set)
- **Run effort**: read from `.task.effort_run` (first-class column; `null` if not set)

`model_run` / `effort_run` are the task's "Run model" / "Run effort" (set with `agkan task update <id> --model-run <model> --effort-run <level>` or from the board's detail panel). They are not in `metadata`, and `agkan task list --json` does not include them — only `agkan task get --json` does.

Pass the Branch/PR values to the sub-agent prompt (Step 6) so it can resume work on the existing branch/PR instead of creating new ones. Carry the run model/effort into Step 5b.

### 5b. Resolve the model and effort for this task

A task's own run model / run effort take precedence over the session defaults from Step 0. This is the same precedence `agkan board` applies when it runs a task.

```bash
TASK_MODEL=$(echo "$TASK" | jq -r '.task.model_run // empty')
TASK_EFFORT=$(echo "$TASK" | jq -r '.task.effort_run // empty')
RUN_MODEL_FOR_TASK=${TASK_MODEL:-$RUN_MODEL}
RUN_EFFORT_FOR_TASK=${TASK_EFFORT:-$RUN_EFFORT}
```

Check whether the current environment can execute `RUN_MODEL_FOR_TASK` using its available delegation tools (or the current agent when delegation is unavailable). An empty value inherits the current model. If an explicit model cannot be honored, do not substitute another model. Instead:

1. Report it to the user: `Task #<id>: run model "<RUN_MODEL_FOR_TASK>" cannot be launched in this environment; use a compatible agent or agkan board.`
2. Revert the task: `agkan task update <id> status ready`
3. Record the task ID as skipped for the rest of this session (see Step 3)
4. Go to Step 8

### 6. Delegate implementation and PR preparation

Use the available sub-agent tool with a general-purpose role, following Agent Compatibility.
Resolve the installed `agkan-subtask` and `key-guidelines` SKILL.md files in the parent.
Pass each absolute path if readable by the sub-agent. If a file is inaccessible to
the sub-agent, embed its current instructions in the prompt. When running inline,
read and follow the same skills in the current agent.

Substitute `<RUN_MODEL>` and `<RUN_EFFORT>` with the values resolved in Step 5b.
Substitute each skill placeholder with its resolved absolute path or current instructions.

````
Delegate(
  role="general-purpose",
  model="<RUN_MODEL>",
  description="Implement task #<id>",
  prompt="""
Please implement the following task.

Load and follow the key-guidelines skill through the environment’s skill mechanism or the following:
<key-guidelines path or instructions>

## Task Information
- ID: <id>
- Title: <title>
- Body: <body>

## Existing Branch/PR (if any)
- Branch: <existing-branch-name or "none">
- PR: <existing-PR-URL or "none">

## Procedure
Load and follow the agkan-subtask skill through the environment’s skill mechanism or the following:
<agkan-subtask path or instructions>

If implementation is blocked or fails, follow agkan-subtask's recovery rules,
record the reason in the task body, and leave the task as `in_progress`.

## Effort
Thoroughness level for this session: <RUN_EFFORT>
- low: Implement quickly with minimal exploration; prefer direct solutions
- medium: Balance thoroughness with speed; standard implementation quality
- high: Be thorough; explore edge cases, add tests, review carefully
- xhigh: Recommended default for coding/agentic work; maximize correctness and edge-case coverage
- max: Reserve for the highest-stakes or most complex tasks
"""
)
````

### 7. Verify task status after implementation

Read the task status after the sub-agent or inline procedure finishes:

```bash
agkan task get <id> --json
```

If the task is still `in_progress`, report any recorded error or blocker from the
task body or the implementation result. Leave the status unchanged and record the
task ID as skipped for this session (Step 3), including when Step 2 of
`agkan-subtask` found a stacking exception. The `agkan-subtask` procedure owns the
transition to `review`. Continue to Step 8.

### 8. Handle interruptions, then ALWAYS re-fetch and continue

**After confirming the task status**, there may be interruptions before you can proceed:

#### Interruption types and how to handle them

| Interruption | How to handle | Then... |
|---|---|---|
| IDE diagnostic (linter, type error, etc.) | Fix the issue immediately | **Resume step 8** |
| User question about the current task | Answer, then fix if needed | **Resume step 8** |
| User explicitly says "stop" / "exit" | Stop the workflow | End session |

**IDE diagnostics (e.g., `<new-diagnostics>` in system-reminder) are part of the current task's implementation — not a reason to end the workflow.** Fix them and continue.

**After handling any interruption, always ask yourself:**
> "Am I in the middle of an agkan-run workflow? If yes, go back to step 8."

Re-fetch the task list to pick up any newly added ready tasks:

```bash
agkan task list --status ready --json
```

If there are no termination instructions from the user and ready tasks exist
(including newly added ones), return to Step 3 to select the next eligible task.

If no eligible ready tasks remain (including when all remaining tasks were skipped), report any skipped tasks and end the session.

---

## Loop Structure

The workflow above (Steps 0–8) is a loop: fetch tasks → select → implement → verify →
handle interruptions → re-fetch → repeat until no ready tasks remain or the user says
stop. If a diagnostic appears or the user asks a question after the sub-agent
completes, handle it and then resume from Step 8 (re-fetch the task list) rather than
ending the session.


---

## Priority Determination Flow

```
Ready task list
    ↓
Sort by priority (Critical → High → Medium → Low)
    ↓
Multiple tasks with same priority?
   Yes → Sort by tag priority (bug → security → ... → docs)
   No  → Keep priority order
    ↓
Apply session skips and the blocker check, then start the top eligible ready task
```

---

## Tag Priority List

See the canonical definition in `agkan/SKILL.md` (Tag Priority section).

---

## Notes

- Always select only 1 task (do not start multiple tasks simultaneously)
- If no tasks exist, end the session
- A successful subtask ends at `review`. Never mark a task `done` here and never wait for the merge; `agkan-review` moves the task to `done` after the PR is merged.
- See Step 7 for status verification and Step 8 for handling interruptions.
