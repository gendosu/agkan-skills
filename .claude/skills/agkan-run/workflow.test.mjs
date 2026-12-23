import assert from "node:assert/strict";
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
