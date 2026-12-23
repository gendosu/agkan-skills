---
name: agkan-subtask-direct
description: Use when a selected task should be implemented and pushed directly on its task branch without a PR.
user-invokable: false
---

# agkan-subtask-direct

## Overview

A workflow to implement a selected task directly on its task branch and mark it as complete without a PR.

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
REVIEW_MODEL=$(echo "$CONFIG" | jq -r '.config.models.review.model // empty')
REVIEW_EFFORT=$(echo "$CONFIG" | jq -r '.config.models.review.effort // "high"')
```

### 1. Update Task to In Progress

```bash
agkan task update <id> status in_progress
```

### 2. Check for Existing Branch

Read the branch from the task's first-class `branch` column:

```bash
BRANCH=$(agkan task get <id> --json | jq -r '.task.branch // empty')
```

**Case A — Branch is non-null:**

Check out the existing branch:

```bash
git fetch --prune origin
```

Use `git checkout "$BRANCH"` if it exists locally, or
`git checkout --track "origin/$BRANCH"` for a remote-only branch. If the branch
also exists on origin, fast-forward with `git merge --ff-only "origin/$BRANCH"`.
If fetch, checkout, or synchronization fails, record the error and stop with
the task `in_progress`.

All subsequent commits and pushes must target this branch.

**Case B — Branch is null:**

Look for an existing branch under either prefix by exact task ID. The title
slug may have changed:

```bash
TASK_ID=<id>
LOCAL_REFS=$(git for-each-ref --format='%(refname:strip=2)' \
  "refs/heads/feat/$TASK_ID-*" "refs/heads/fix/$TASK_ID-*") &&
REMOTE_REFS=$(git ls-remote --heads origin \
  "refs/heads/feat/$TASK_ID-*" "refs/heads/fix/$TASK_ID-*") &&
BRANCH_CANDIDATES=$(printf '%s\n' "$LOCAL_REFS" "$REMOTE_REFS" |
  sed -e 's/^[[:xdigit:]]*[[:space:]]refs\/heads\///' -e '/^$/d' | sort -u) ||
  { printf '%s\n' 'Branch lookup failed.' >&2; exit 1; }
```

- If lookup fails, record the error and stop with the task `in_progress`.
- If more than one distinct name matches, record the candidates and stop with
  the task `in_progress`.
- If one name matches, use it as `BRANCH`, persist it with the command below,
  and resume from Case A. If the remote branch was found but is outside the
  configured fetch refspec, fetch
  `refs/heads/$BRANCH:refs/remotes/origin/$BRANCH` explicitly before resuming.

If no branch matches, generate a name from the task ID and title:

- If the task has a `bug` or `security` tag → prefix `fix/`
- Otherwise → prefix `feat/`
- Format: `<prefix>/<id>-<title-slug>` (e.g., `feat/42-add-login-page`)

```bash
DEFAULT_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@')
git fetch origin && git checkout -b <branch-name> origin/$DEFAULT_BRANCH
```

Persist the generated branch name to the task:

```bash
agkan task update <id> --branch <branch-name>
```

If the branch write fails, record the error and stop with the task `in_progress`.

### 3. Implementation

On the default branch, read the saved SHA with
`agkan task meta get <id> review_base --json` and reuse `.data.value` on resume.
If no SHA is saved and no task commits exist, save the full `git rev-parse HEAD` SHA via
`agkan task meta set <id> review_base <sha>` before the first task commit.
If the original base cannot be established or saved, record the problem in the
task body and stop with the task `in_progress`.

Implement according to the task requirements.

Refer to /key-guidelines during implementation to maintain code quality.

### 4. Verify the Change

Run the tests relevant to the change and the project's configured lint and type
checks before committing. Examples of lint and type checks:

- TypeScript: `npx tsc --noEmit`
- ESLint: `npx eslint .`
- RuboCop: `bundle exec rubocop`
- Ruff (Python): `ruff check .`
- Other: run the appropriate tool for the project language

For a task tagged `bug`, show the reproduction failing before the fix and passing
after it. If a reproduction test is impractical, record why and report the
closest check you performed and its result. If no tests apply (for example, a
docs-only change), record the substitute check and its result.

Re-read the current task body and update its verification section, preserving
the rest. Include commands run, their results, and checks not run with their
reasons. A check failure is acceptable only after confirming and recording the
same failure on the base revision with the same check. For any other failure,
or when a required check cannot be run or is prohibited, record it and stop with
the task `in_progress`. Mark checks you could not run as "Not run."

### 5. Commit

> Committing and pushing the implementation is required and must not be skipped.
> This step must complete before advancing to Steps 7 and 8. Once Step 4 passes, do
> not skip the commit for any reason, including approaching context limits.

On resume, if the implementation is already committed, verify the task diff
using the base from Step 7 and rerun Step 4 on the current code. Reuse those
commits and verify the push below. Continue only if the diff contains task
changes and the working tree has no pending task changes.

Stage files by specifying them explicitly. Do not use `git add -A` as it risks including unintended files such as `.env` or credentials.

```bash
git add <file1> <file2> ...
git commit -m "<commit message>"
# If a branch was checked out from the task's branch column, push to it; otherwise push to current branch
git push -u origin <branch-name-or-current>
```

> **Note**: Do not use `git add -A` or `git add .`. Files containing `.env`, `credentials.*`, or secrets may be committed unintentionally.

**After push, verify it succeeded before proceeding to Step 7:**

```bash
git ls-remote --heads origin "refs/heads/<branch-name-or-current>"
```

If the push fails, or the lookup fails or does not show HEAD at the remote
branch, record the error in the task body and do NOT proceed to Step 7.
Leave the task as `in_progress`.

**Recovery: If interrupted during Steps 3–5**

If an error, permission denial, or user interruption occurs during implementation (Step 3), verification (Step 4), or commit/push (Step 5):
1. Do NOT update the task status to `done`
2. Record what happened in the task body
3. Leave the task as `in_progress` — complete the remaining steps before re-evaluating

### 6. Update Checkboxes

If the task body contains `- [ ]` checklist items, update items completed during this implementation.

1. Retrieve the current body:

```bash
TASK_JSON=$(agkan task get <id> --json)
CURRENT_BODY=$(echo "$TASK_JSON" | jq -r '.task.body // empty')
```

2. Check whether the body contains unchecked items. If none found, **skip this step**:

```bash
echo "$CURRENT_BODY" | grep -q -- '- \[ \]' || echo "No unchecked items — skipping"
```

3. For each item completed in this implementation, replace its `- [ ]` with `- [x]`. Write the updated body to a temp file and apply:

```bash
cat > /tmp/agkan_checkbox_$$.md << 'BODY'
<updated body with completed items marked as - [x]>
BODY
agkan task update <id> --file /tmp/agkan_checkbox_$$.md
```

> Only mark items that were actually completed in this session. Leave pending items as `- [ ]`.

### 7. Self-Review

> Avoid duplicating a review already completed with equivalent scope. Otherwise, use
> an independent review when available, or perform the same checks directly.

Review the full diff of this task, including commits from earlier sessions.
Resolve the repository's default branch and fetch `origin`. On a task branch,
use `git merge-base origin/<default-branch> HEAD` for `<review-base>`. On the
default branch, re-read the SHA saved in Step 3, even after pushing has advanced
`origin/<default-branch>`. Confirm the chosen SHA is an ancestor of HEAD. If
base resolution fails, the diff cannot be read, or the diff is empty, record the
reason in the task body and stop with the task `in_progress`.

Before updating the task status, review the implementation. When using a
general-purpose sub-agent, substitute `<REVIEW_MODEL>` and `<REVIEW_EFFORT>`
with the values fetched in Step 0:

```
Delegate(
  role="general-purpose",
  model="<REVIEW_MODEL>",
  description="Self-review task #<id> implementation",
  prompt="""Review the implementation of the following task.

Task #<id>: <title>

Task body:
<body>

Review the git changes (run `git diff <review-base> HEAD` to see them) against the original plan and coding standards. Check for correctness, security issues, and code quality.

Report all issues found, each annotated with a severity (critical/major/minor) and a
confidence level. Do not filter by severity in this report — filtering, if needed, is
the responsibility of the caller reading this review, not this step.

## Effort / Thoroughness
Thoroughness/effort level: <REVIEW_EFFORT>
- low: Quick pass. Focus on obvious correctness and security issues.
- medium: Standard review. Check correctness, security, and code quality.
- high: Deep review. Additionally examine edge cases, test coverage, and architectural fit.
- xhigh: Recommended default for coding/agentic work; maximize correctness and edge-case coverage.
- max: Reserve for the highest-stakes or most complex tasks.
"""
)
```

Fix all critical findings. Fix major findings or record the reason for leaving
each one in the task body, preserving the rest. Minor fixes are optional.

Before fixing findings, record the reviewed HEAD SHA. Rerun the affected checks
from Step 4 before committing fixes, push and verify as in Step 5, and update
the task body's verification section. Re-review only the fix diff
(`git diff <previously-reviewed-sha> HEAD`). After at most two re-review rounds,
if a critical finding remains, record it in the task body and stop with the task
`in_progress`.

### 8. Update task to done

Only execute this step if implementation succeeded — specifically, if ALL of the following conditions are met:

> **Scope note**: The interruption guard below applies **only to this status
> transition decision** — not to Steps 3–7. If a confirmation or interruption
> occurred during implementation and has since been resolved, complete Steps 3–7
> before evaluating the guard below.

**Implementation succeeded** means ALL of the following:
- At least one task commit is present in the range from Step 7, from this or an earlier session
- Actual code/file changes were committed (not just task management operations)
- The remote task branch was verified at the reviewed HEAD (Step 5, and again after review fixes)
- Step 4's verification requirements are satisfied and the task body contains the latest evidence
- The full, non-empty task diff was reviewed, any fixes were re-reviewed, and all critical and major findings were handled as required in Step 7

**The following do NOT count as implementation:**
- `agkan task comment add` (comment additions only)
- `agkan task update --body` / `--file` (body/metadata updates only)
- Discussion or planning without code changes

**Before updating to done, verify the task commit range:**

```bash
git log --oneline <review-base>..HEAD
```

If there are no task commits in the range, do NOT update the status to done.
**Surface the failure** by appending an error line to the task body, then leave
the task as `in_progress`:

```bash
# Surface silent failure: no commit was made
agkan task get <id> --json
# Write body to tmp file and update using --file to preserve newlines
cat > /tmp/agkan_body_$$.md << 'BODY'
<existing body>

Error: Skill reached end without a commit. Implementation was not completed — files may remain uncommitted in the working tree. Manual intervention required.
BODY
agkan task update <id> --file /tmp/agkan_body_$$.md
# Do NOT run: agkan task update <id> status done
```

**If a critical error occurred** (e.g., git push failed, permission denied, commit failed), do NOT update the status to done. Leave the task as `in_progress` and record the error details in the task body:

```bash
# On error: record what went wrong in the task body (optional but recommended)
agkan task get <id> --json
# Write body to tmp file and update using --file to preserve newlines
cat > /tmp/agkan_body_$$.md << 'BODY'
<existing body>

Error: <error description>
BODY
agkan task update <id> --file /tmp/agkan_body_$$.md
# Do NOT run: agkan task update <id> status done
```

**If only task management operations were performed** (comments, body updates, no commits), do NOT update the status to done. Leave the task as `in_progress`.

**If implementation succeeded** (commits were made and pushed), update to done:

```bash
agkan task update <id> status done
```

---

## Important Notes

- Follow Step 2 to resume a recorded branch, recover a single branch by task ID, or create and record a new one.
- Do not create a PR
- The condition for moving a task to `done` (commit made, no critical error) is defined in full in Step 8 above — see that step for the exact rule; it is not repeated here
- This skill is used after task selection (task selection is done with the `agkan-run-direct` skill)
