---
name: agkan-subtask
description: Use when a task has been selected and you need to implement it in an isolated (forked) context - handles in_progress update, branch creation, implementation, PR creation, and marking review.
user-invokable: false
metadata:
  context: fork
---

# agkan-subtask

## Overview

Workflow to implement a selected task on a new branch, create a PR, and move to review.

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

### 2. Check for Existing Branch/PR

Use any Branch and PR values passed by `agkan-run` as context for resuming work.
Read the current branch from the task's first-class `branch` column:

```bash
TASK_JSON=$(agkan task get <id> --json)
BRANCH=$(echo "$TASK_JSON" | jq -r '.task.branch // empty')
```

**Resolve the effective base.** Case A and Step 6 use the branch this task's work is based on. Run this snippet whenever one of them needs `EFFECTIVE_BASE`, so a blocker PR that merged in the meantime is no longer used:

```bash
DEFAULT_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@')
STACK_BASE=$(agkan task meta get <id> stack_base --json 2>/dev/null | jq -r '.data.value // empty')
# The stack base applies only while its PR is open; after it merges, GitHub retargets to the default branch.
EFFECTIVE_BASE=$DEFAULT_BRANCH
if [ -n "$STACK_BASE" ]; then
  STACK_REF=$(git ls-remote --heads origin "refs/heads/$STACK_BASE") &&
    if [ -n "$STACK_REF" ]; then
      STACK_STATE=$(gh pr view "$STACK_BASE" --json state -q .state) &&
        case "$STACK_STATE" in
          OPEN) EFFECTIVE_BASE=$STACK_BASE ;;
          MERGED|CLOSED) ;;
          *) false ;;
        esac
    fi
fi
```

If the query fails, record the error and stop with the task `in_progress`.

Also parse the task body for a `PR:` label:

```
PR: <URL>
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

Then resolve `EFFECTIVE_BASE` (snippet above) and check for conflicts with it:

```bash
# Fast-forwards a branch without commits of its own; fails only if it has diverged
git merge --ff-only "origin/$EFFECTIVE_BASE"
```

If this check fails (exit code non-zero), the branch has diverged and there may be
conflicts. Record the error in the task body, report it, and stop with the task
still `in_progress`:

```
ERROR: Branch '<existing-branch-name>' has conflicts with '$EFFECTIVE_BASE'.
Please resolve the conflicts manually before resuming this task.
```

If no conflicts are detected, continue from Step 4 (skip Step 3, as the branch is already recorded in the task).

**Case B — Branch is null:**

First decide the branch to start from (the *stack base*).

1. Collect the unresolved blockers — blockers whose status is neither `done` nor `closed`:

```bash
DEFAULT_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@')
agkan task block list <id> --json | jq -r '.blockedBy[] | select(.status | IN("done", "closed") | not) | "\(.id) \(.status)"'
```

2. If there are no unresolved blockers, the stack base is `$DEFAULT_BRANCH`. Go to "Find or create the branch".

3. The repository must delete head branches on merge (`gh repo view --json deleteBranchOnMerge -q .deleteBranchOnMerge` returns `true`). Without it, GitHub does not retarget a stacked PR to the default branch when the blocker's PR merges. Every unresolved blocker must also satisfy all of the following:
   - its status is `review`
   - it has a PR URL: the `PR: <URL>` label in its body, or else its `pr` metadata (`agkan task meta get <blocker-id> pr --json | jq -r '.data.value // empty'`)
   - `gh pr view <URL> --json state,headRefName,baseRefName` returns `state` = `OPEN`

4. The unresolved blockers' PRs must form one chain: every PR except the bottom one has a `baseRefName` equal to the `headRefName` of another PR in the set, and walking down from the top PR visits every PR in the set. The top PR is the one whose `headRefName` is not the `baseRefName` of any other PR in the set. The bottom PR's base may be any branch.

5. If step 3 or step 4 fails, this is a stacking exception. Record in the task body which blocker failed which condition, leave the task as `in_progress`, do not create a branch, and stop. The task waits for a human.

6. Otherwise the stack base is the top PR's `headRefName`. Record it:

```bash
agkan task meta set <id> stack_base <stack-base>
```

If the metadata write fails, record the error and stop with the task `in_progress`.

**Find or create the branch.** After resolving the blockers and recording
`stack_base` when applicable, look for both prefixes by exact task ID. This
allows recovery even if the task title changed before the branch was recorded:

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
- If one name matches, use it as `BRANCH` and run the PR lookup from Step 6 with
  `--state all`. If a same-repository PR is `MERGED` or `CLOSED`, record its
  URL and state and stop with the task `in_progress`. If lookup succeeds with
  no such PR, record the name via Step 3 and resume from Case A. If the remote
  branch was found but is outside the configured fetch refspec, fetch
  `refs/heads/$BRANCH:refs/remotes/origin/$BRANCH` explicitly before resuming.

If no branch matches, generate a branch name from the task ID and title:

- If the task has a `bug` or `security` tag → prefix `fix/`
- Otherwise → prefix `feat/`
- Format: `<prefix>/<id>-<title-slug>` (e.g., `feat/42-add-login-page`)

```bash
git fetch origin && git checkout -b <branch-name> origin/<stack-base>
```

Then continue to Step 3.

### 3. Write Branch Name to Task

```bash
agkan task update <id> --branch <branch-name>
```

This stores the branch as a first-class column on the task record so subsequent skill executions can resume work on the correct branch.
If the branch write fails, record the error and stop with the task `in_progress`.

### 4. Implementation

Implement according to the task content.

Load and follow the `key-guidelines` skill via the environment's skill mechanism,
its resolved path, or the supplied instructions.

#### Verification before Step 5

Run the tests relevant to the change and the project's configured lint and type
checks before committing. For a task tagged `bug`, show the reproduction failing
before the fix and passing after it. If a reproduction test is impractical,
record why and report the closest check you performed and its result. If no
tests apply (for example, a docs-only change), record the substitute check and
its result.

Record the commands, their results, and any checks not run with the reason.
A check failure is acceptable only after confirming and recording the same
failure on the effective base with the same check. For any other failure, or
when a required check cannot be run or is prohibited, record the evidence in
the task body and stop with the task `in_progress`. Mark checks you could not
run as "Not run." Also update the verification section of any known existing PR
as described in Step 6.

### 5. Commit and Push

On resume, if the implementation is already committed, verify the task diff
against the effective base and rerun Step 4 on the current code. Reuse those
commits and verify the push below. Continue only if the diff contains task
changes and the working tree has no pending task changes.

Stage files by specifying them explicitly. Do not use `git add -A` as it risks including unintended files such as `.env` or credentials.

```bash
git add <file1> <file2> ...
git commit -m "<commit message>"
git push -u origin <branch-name>
```

> **Note**: Do not use `git add -A` or `git add .`. Files containing `.env`, `credentials.*`, or secrets may be committed unintentionally.

**After push, verify it succeeded before proceeding to Step 6:**

```bash
git ls-remote --heads origin "refs/heads/<branch-name>"
```

If the push fails, or the lookup fails or does not show HEAD at the remote
branch, record the error in the task body and do NOT proceed to PR creation.
Leave the task as `in_progress`.

**Recovery: If interrupted during Steps 4–9**

If an error, permission denial, or user interruption prevents completing any of Steps 4–9:
1. Do NOT update the task status to `review`
2. Record what happened in the task body
3. Leave the task as `in_progress` — complete the remaining steps before re-evaluating

### 6. Create PR

> An open PR is required after a verified push, before advancing to Steps 7–10.
> Do not skip this step for any reason, including approaching context limits.

Do not include agkan task IDs in GitHub PR or issue titles, bodies, or comments, even when copying text from a task or commit. This applies to all formats, including prefixed IDs, bare numbers, and task URLs containing IDs.

Include a verification section in the PR body with commands run, results, and
checks not run with their reasons. Use the repository PR template's verification
section if available.

If a `PR:` label was found in the task body (Step 2), verify the PR is open
and has this task's head branch in the same repository
(`gh pr view <PR URL> --json state,headRefName,isCrossRepository`), then reuse
it. Stop with the task `in_progress` if it does not match. When there is no label,
run the lookup below before creating a PR. Reuse the single matching open PR
and pass its URL to Step 7. Stop with the task `in_progress` and record the
reason if any query fails or multiple matching open PRs are found.

**PR lookup.** Run in the repository that would receive the PR. The initial
query filters by head branch. The JSON filter excludes forks and requires an
exact branch name:

```bash
PRS=$(gh pr list --head "$BRANCH" --state open --limit 1000 \
  --json headRefName,isCrossRepository,state,url) &&
MATCHING_PRS=$(printf '%s\n' "$PRS" | jq -e --arg branch "$BRANCH" '
  if type != "array" or length >= 1000 then error("PR lookup incomplete")
  else map(select(.headRefName == $branch and .isCrossRepository == false))
  end') ||
  { printf '%s\n' 'PR lookup failed.' >&2; exit 1; }
```

When reusing a PR, fetch its current body with
`gh pr view <PR URL> --json body -q .body`, replace only its
verification section (add it if absent), and submit the preserved body with
`gh pr edit <PR URL> --body-file <updated-file>`. Use the same procedure when
verification results change after review. If fetching the body fails, stop
without editing it.

If the successful lookup found no matching open PR and there was no label,
create a new PR as a **draft**:

Resolve `EFFECTIVE_BASE` (snippet in Step 2) right before creating the PR — the blocker's PR may have merged during implementation, and its branch may already be deleted:

```bash
gh pr create --draft --head "$BRANCH" --base "$EFFECTIVE_BASE" --title "<title>" --body-file <body-file>
```

When `EFFECTIVE_BASE` is the stack base, the PR is stacked on the blocker's PR. GitHub retargets it to the default branch when the blocker's PR merges. Do not register it as a GitHub native stack (`gh stack`): PRs in a native stack cannot be merged with `gh pr merge`, and the stack pins the bottom PR's base.

A draft PR stays a draft while the task remains `in_progress`. It is marked ready for review in Step 10 when the task advances to `review`.

### 7. Add PR Information to Task

Retrieve the current task body with `agkan task get <id> --json`. If no
`PR:` line exists, append one standalone `PR: <PR URL>` line using the URL
from Step 6, preserving the rest of the body (write via a temporary file and
`agkan task update <id> --file <file>`). If the same label is already present
once, skip the body write. If the body read fails or different or multiple
labels exist, record the problem and stop with the task `in_progress`.

In both successful cases, run `agkan task meta set <id> pr <PR URL>` so a retry
also repairs missing metadata after a successful body write. On either write
failure, stop with the task `in_progress`.

### 8. Update Checkboxes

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

### 9. Self-Review

> Avoid duplicating a review already completed with equivalent scope. Otherwise, use
> an independent review when available, or perform the same checks directly.

Fetch `origin` and read the open PR's current base with
`gh pr view <PR URL> --json baseRefName -q .baseRefName`. Use that branch as
the effective base for the full three-dot diff, including all task commits from
earlier sessions and excluding the blocker's changes while the PR is stacked.
If resolving the base or reading the diff fails, or the diff is empty, record the
reason and stop with the task `in_progress`.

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

Review the git changes (run `git diff origin/<effective-base>...HEAD` to see them) against the original plan and coding standards. Check for correctness, security issues, and code quality.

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
each one in the PR body, preserving the rest. Minor fixes are optional.

Before fixing findings, record the reviewed HEAD SHA. Rerun the affected checks
from Step 4 before committing fixes, push and verify as in Step 5, and update
the PR's verification section (Step 6). Re-review only the fix diff
(`git diff <previously-reviewed-sha> HEAD`). After at most two re-review rounds,
if a critical finding remains, record it in the task body and stop with the task
`in_progress`.

### 10. Update Task to Review

Only execute this step if implementation succeeded — specifically, if ALL of the following conditions are met:

**Implementation succeeded** means ALL of the following:
- At least one task commit is present on the task branch, from this or an earlier session (verify against the PR base)
- Actual code/file changes were committed (not just task management operations)
- The remote task branch was verified at the reviewed HEAD (Step 5, and again after review fixes)
- The open PR URL is recorded in the task body and metadata (Steps 6–7)
- Step 4's verification requirements are satisfied and the PR contains the latest evidence (Step 6)
- Checklist items were updated when applicable (Step 8)
- The full, non-empty PR diff was reviewed, any fixes were re-reviewed, and all critical and major findings were handled as required in Step 9

> **Scope note**: The interruption guard below applies **only to this status
> transition decision** — not to Steps 4–9. If a confirmation or interruption
> occurred during implementation and has since been resolved, complete the
> remaining implementation steps before evaluating the guard below.

**The following do NOT count as implementation:**
- `agkan task comment add` (comment additions only)
- `agkan task update --body` / `--file` (body/metadata updates only)
- Discussion or planning without code commits

**If a critical error occurred** (e.g., git push failed, PR creation failed, permission denied), do NOT update the status to review. Leave the task as `in_progress` and record the error details in the task body:

```bash
# On error: record what went wrong in the task body (optional but recommended)
agkan task get <id> --json
agkan task update <id> body "<existing body>\n\nError: <error description>"
# Do NOT run: agkan task update <id> status review
```

**If an unresolved interruption remains at this point** (e.g., push, PR creation, or review could not complete, a tool use is still blocked, or the skill is still awaiting user clarification), do NOT update the status to `review`. Leave the task as `in_progress`:

```bash
# When an unresolved interruption prevents completion: do NOT advance to review
# Resolve the interruption, complete the remaining steps, then re-evaluate
# Do NOT run: agkan task update <id> status review
```

`review` status means implementation is **fully complete** — a PR has been successfully created and is awaiting human review. It does **not** mean "paused waiting for user input".

Whenever the task is left as `in_progress` for any of the reasons above, leave the PR as a draft — do not run `gh pr ready`.

**If implementation succeeded**, first convert a draft PR back to a normal PR, then update to review.

`review` means the PR is awaiting human review, so it must not remain a draft. If the PR is a draft (opened as a draft in Step 6, or in an earlier session), mark it ready for review. `<PR URL>` is the URL from Step 6 or from the existing `PR:` label:

```bash
PR_STATE=$(gh pr view <PR URL> --json state,isDraft) &&
  case "$(printf '%s\n' "$PR_STATE" | jq -r 'select(.state == "OPEN") | .isDraft')" in
    true) gh pr ready <PR URL> ;;
    false) ;;
    *) false ;;
  esac
```

If this check or the readiness update fails, record the error and leave the task
`in_progress`. Otherwise, update the status:

```bash
agkan task update <id> status review
```

Confirm the update succeeded:

```bash
agkan task get <id> --json
```

Verify that the status is `review`. If it is still `in_progress`, retry the update command.

### 11. End of task

Once the task is at `review`, report the result (task ID, PR URL, status `review`) and END.
Do NOT wait for the PR to be merged. Do NOT move the task to `done`. Do NOT ask whether
to wait or whether to mark it done. The `review` → `done` (or `close`) transition is
handled by the `agkan-review` skill in a separate session after the PR is merged/closed.

---

## Important Notes

- This skill ends at `review`. Never mark the task `done` here and never wait for the merge; `agkan-review` moves the task to `done` after the PR is merged.
- The condition for moving a task to `review` (commit made, no critical error, no unresolved interruption) is defined in full in Step 10 above — see that step for the exact rule; it is not repeated here
- This skill is used after task selection (task selection is done with `agkan-run` skill)
