import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { evaluateCommand, DENY_REASON, PASS_DECISION } from "./env-guard.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "env-guard.mjs");

const denied = [
  "env",
  "  env  ",
  "printenv",
  "env | grep TOKEN",
  "env|sort",
  "env > /tmp/out.txt",
  "env 2>&1 | head",
  "env -0",
  "env -u HOME",
  "printenv -0",
  "/usr/bin/env",
  "sudo env",
  "command env",
  "FOO=1 env",
  "cd /tmp && env",
  "ls; env",
  "echo $(env)",
  "echo `env`",
  "sh -c 'env'",
  "bash -c \"env | grep A\"",
  "export",
  "export -p",
  "declare -x",
  "declare -p",
  "declare -px",
  "declare",
  "typeset -x",
  "set",
  "cat /proc/self/environ",
  "cat /proc/1234/environ | tr '\\0' '\\n'",
  "strings /proc/$$/environ",
  "node -e 'console.log(process.env)'",
  "node -e \"console.log(JSON.stringify(process.env))\"",
  "node -p process.env",
  "node --eval 'Object.entries(process.env).forEach(console.log)'",
  "echo \"$(env)\"",
  "X=\"$(env | head)\"; echo $X",
  "echo \"`env`\"",
  "eval env",
  "eval \"env | grep A\"",
  "env # list everything",
  "echo | xargs env",
  "python3 -c 'import os; print(os.environ)'",
  "python -c \"import os, json; print(json.dumps(dict(os.environ)))\"",
];

const allowed = [
  "",
  "ls -la",
  "env FOO=1 cmd",
  "env -i PATH=/bin sh",
  "env node script.js",
  "printenv NAME",
  "printenv BOARD_API_URL",
  "echo $NAME",
  "echo \"$GITHUB_TOKEN\" | wc -c",
  "#!/usr/bin/env node",
  "cat <<'EOF' > run.sh\n#!/usr/bin/env bash\necho hi\nEOF",
  "export FOO=1",
  "export -n FOO",
  "declare -x FOO=1",
  "declare -p FOO",
  "declare -i n=1",
  "declare -f",
  "set -e",
  "set -o pipefail",
  "grep env README.md",
  "echo 'env'",
  "echo \"a; env\"",
  "node -e 'console.log(process.env.FOO)'",
  "node -e 'console.log(process.env[\"FOO\"])'",
  "node script.js",
  "node -e 'console.log(1)'",
  "cat /proc/cpuinfo",
  "sh -c 'printenv HOME'",
  "npm test",
  "echo \"$(printenv HOME)\"",
  "eval \"printenv HOME\"",
  "ls # env",
  "python3 -c 'import os; print(os.environ.get(\"HOME\"))'",
  "python3 -c 'import os; print(os.environ[\"HOME\"])'",
  "python3 script.py",
];

for (const cmd of denied) {
  test(`denies: ${JSON.stringify(cmd)}`, () => {
    assert.deepEqual(evaluateCommand(cmd), { decision: "deny", reason: DENY_REASON });
  });
}

for (const cmd of allowed) {
  test(`passes through: ${JSON.stringify(cmd)}`, () => {
    assert.deepEqual(evaluateCommand(cmd), PASS_DECISION);
  });
}

function runHook(stdin, hookEnv) {
  const env = { ...process.env, CLAUDE_PLUGIN_ROOT: "", GROK_HOOK_EVENT: "", ...hookEnv };
  const result = spawnSync(process.execPath, [script], { input: stdin, encoding: "utf8", env });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("cli: denies env from PreToolUse payload", () => {
  const out = runHook(JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "env" } } }));
  assert.equal(out.status, 0);
  assert.equal(out.stderr, "");
  assert.deepEqual(JSON.parse(out.stdout), { decision: "deny", reason: DENY_REASON });
});

// agy 1.1.27 treats a response without `decision` (e.g. `{}`) as a deny with an empty reason,
// so anything we do not block must explicitly defer to the normal permission flow with "ask".
test("pass-through decision is ask, never allow", () => {
  assert.deepEqual(PASS_DECISION, { decision: "ask" });
});

test("cli: passes through an ordinary command", () => {
  const out = runHook(JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "ls" } } }));
  assert.equal(out.status, 0);
  assert.deepEqual(JSON.parse(out.stdout), PASS_DECISION);
});

test("cli: passes through on malformed stdin", () => {
  const out = runHook("not json");
  assert.equal(out.status, 0);
  assert.deepEqual(JSON.parse(out.stdout), PASS_DECISION);
});

test("cli: passes through when CommandLine is missing", () => {
  const out = runHook(JSON.stringify({ toolCall: { name: "run_command", args: {} } }));
  assert.equal(out.status, 0);
  assert.deepEqual(JSON.parse(out.stdout), PASS_DECISION);
});

for (const [format, toolPayload, deny, pass] of [
  [
    "tool_name/tool_input",
    (command) => ({ tool_name: "Bash", tool_input: { command } }),
    {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: DENY_REASON,
      },
    },
    {},
  ],
  [
    "toolName/toolInput",
    (command) => ({ toolName: "run_terminal_command", toolInput: { command } }),
    { decision: "deny", reason: DENY_REASON },
    { decision: "defer" },
  ],
]) {
  for (const [label, command, expected] of [
    ["denies an environment dump", "env", deny],
    ["passes through an ordinary command", "printenv NAME", pass],
    ["passes through an empty command", "", pass],
    ["passes through a missing command", undefined, pass],
    ["passes through a non-string command", ["env"], pass],
  ]) {
    test(`cli: ${format} ${label}`, () => {
      const out = runHook(JSON.stringify(toolPayload(command)));
      assert.equal(out.status, 0);
      assert.equal(out.stderr, "");
      assert.deepEqual(JSON.parse(out.stdout), expected);
    });
  }
}

for (const [label, input] of [
  ["empty stdin", ""],
  ["a null payload", "null"],
  ["an unknown payload", JSON.stringify({ tool: "shell", command: "env" })],
  ["an invalid tool name", JSON.stringify({ tool_name: {}, tool_input: { command: "env" } })],
]) {
  test(`cli: passes through ${label}`, () => {
    const out = runHook(input);
    assert.equal(out.status, 0);
    assert.equal(out.stderr, "");
    assert.deepEqual(JSON.parse(out.stdout), PASS_DECISION);
  });
}

for (const [label, env, expected] of [
  ["shared plugin", { CLAUDE_PLUGIN_ROOT: here }, {}],
  [
    "camel-case hook runner",
    { CLAUDE_PLUGIN_ROOT: here, GROK_HOOK_EVENT: "pre_tool_use" },
    { decision: "defer" },
  ],
]) {
  test(`cli: ${label} defers when stdin cannot identify the format`, () => {
    for (const input of ["", "not json", "{}", '{"toolCall":"unknown"}']) {
      const out = runHook(input, env);
      assert.equal(out.status, 0);
      assert.equal(out.stderr, "");
      assert.deepEqual(JSON.parse(out.stdout), expected);
    }
  });
}
