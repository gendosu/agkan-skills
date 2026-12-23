import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const run = readFileSync(new URL("./SKILL.md", import.meta.url), "utf8");
const subtask = readFileSync(new URL("../agkan-subtask/SKILL.md", import.meta.url), "utf8");

test("agkan-run delegates the procedure and leaves the review transition to agkan-subtask", () => {
  const delegation = run.split("### 6.")[1]?.split("### 7.")[0];
  assert.match(delegation, /Load and follow the agkan-subtask skill/);
  assert.match(delegation, /absolute path/);
  assert.match(delegation, /embed its current instructions/);
  assert.doesNotMatch(delegation, /agkan task update|gh pr create/);
  assert.doesNotMatch(run, /agkan task update[^\n]+status review/);
  assert.match(subtask, /### 8\. Update Checkboxes[\s\S]*### 9\. Self-Review[\s\S]*### 10\. Update Task to Review/);
  assert.match(subtask, /Do not include agkan task IDs in GitHub PR or issue titles, bodies, or comments/);
});

test("only done and review blockers permit dispatch", () => {
  const blockerCheck = run.split("### 4.")[1]?.split("### 5.")[0];
  const jqFilter = blockerCheck?.match(/jq -e '([^']+)'/)?.[1];
  assert.ok(jqFilter, "Step 4 declares an eligibility filter");

  const cases = [
    { statuses: [], passes: true },
    { statuses: ["done"], passes: true },
    { statuses: ["review", "done", "review"], passes: true },
    { statuses: ["review", "ready"], passes: false },
    { statuses: ["review", "in_progress"], passes: false },
    { statuses: ["review", "closed"], passes: false },
  ];

  for (const { statuses, passes } of cases) {
    const blockedBy = statuses.map((status) => ({ status }));
    const result = spawnSync("jq", ["-e", jqFilter], {
      input: JSON.stringify({ blockedBy }),
      encoding: "utf8",
    });
    assert.ifError(result.error);
    assert.equal(result.status, passes ? 0 : 1, statuses.join(", "));
  }
});

test("a stacking exception leaves the task in progress and out of the session loop", () => {
  const selection = run.split("### 3.")[1]?.split("### 4.")[0];
  const verification = run.split("### 7.")[1]?.split("### 8.")[0];
  const loop = run.split("### 8.")[1]?.split("## Loop Structure")[0];

  assert.match(subtask, /stacking exception[^\n]+leave the task as `in_progress`/);
  assert.match(verification, /still `in_progress`[\s\S]+task ID as skipped for this session/);
  assert.match(loop, /agkan task list --status ready[\s\S]+return to Step 3/);
  assert.match(selection, /skip any task whose ID was recorded as skipped in Step 5b or Step 7/);
});
