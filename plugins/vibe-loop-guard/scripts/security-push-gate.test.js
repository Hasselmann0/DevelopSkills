"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const {
  splitShellSegments,
  tokenize,
  detectGitPushTargets,
  validateRepoGates,
  emitFailClosed,
  evaluateClaudePayload,
  evaluateAntigravityPayload,
} = require("./security-push-gate.js");

function createTempGitRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vibe-gate-test-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "README.md"), "hello\n", "utf8");
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: dir });
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  return { dir, head, gitDir: path.join(dir, ".git") };
}

test("parser detects git push with Windows quoted paths (with and without trailing backslash) and git.exe path", () => {
  const cmdTrailing = 'Set-Location "C:\\Projects\\my-repo\\" ; git push origin main';
  const t1 = detectGitPushTargets(cmdTrailing, "C:\\Initial");
  assert.equal(t1.length, 1);
  assert.equal(t1[0].cwd, path.resolve("C:\\Initial", "C:\\Projects\\my-repo\\"));

  const cmdNoTrailing = 'Set-Location "C:\\Projects\\my-repo" ; git push origin main';
  const t2 = detectGitPushTargets(cmdNoTrailing, "C:\\Initial");
  assert.equal(t2.length, 1);
  assert.equal(t2[0].cwd, path.resolve("C:\\Initial", "C:\\Projects\\my-repo"));

  const cmdDashC = 'git -C "C:\\Projects\\my-repo" push origin main';
  const t3 = detectGitPushTargets(cmdDashC, "C:\\Initial");
  assert.equal(t3.length, 1);
  assert.equal(t3[0].cwd, path.resolve("C:\\Initial", "C:\\Projects\\my-repo"));

  const cmdGitExe = '& "C:\\Program Files\\Git\\bin\\git.exe" push origin main';
  const t4 = detectGitPushTargets(cmdGitExe, "C:\\Initial");
  assert.equal(t4.length, 1);
  assert.equal(t4[0].cwd, "C:\\Initial");
});

test("parser handles case-insensitive Set-Location flags, pushd, subshells and & operator", () => {
  const base = path.resolve(os.tmpdir(), "base-dir");

  const t1 = detectGitPushTargets("Set-Location -path ../repoA ; git push", base);
  assert.equal(t1.length, 1);
  assert.equal(t1[0].cwd, path.resolve(base, "../repoA"));

  const t2 = detectGitPushTargets("Set-Location -LiteralPath ../repoB ; git push", base);
  assert.equal(t2.length, 1);
  assert.equal(t2[0].cwd, path.resolve(base, "../repoB"));

  const t3 = detectGitPushTargets("pushd ../repoC && (git push origin main)", base);
  assert.equal(t3.length, 1);
  assert.equal(t3[0].cwd, path.resolve(base, "../repoC"));

  const t4 = detectGitPushTargets("& git push origin main", base);
  assert.equal(t4.length, 1);
  assert.equal(t4[0].cwd, base);

  const t5 = detectGitPushTargets('env git --git-dir "../other/.git" push origin main', base);
  assert.equal(t5.length, 1);
  assert.equal(t5[0].gitDir, path.resolve(base, "../other/.git"));

  const t6 = detectGitPushTargets("GIT_DIR=../envrepo/.git git push", base);
  assert.equal(t6.length, 1);
  assert.equal(t6[0].gitDir, path.resolve(base, "../envrepo/.git"));
});

test("parser avoids false positive on git commit messages mentioning git push", () => {
  const targets = detectGitPushTargets('git commit -m "fix git push gate"', process.cwd());
  assert.equal(targets.length, 0);
  assert.deepEqual(splitShellSegments('git commit -m "a; git push"'), ['git commit -m "a; git push"']);
  assert.deepEqual(tokenize('git commit -m "fix git push"'), ["git", "commit", "-m", "fix git push"]);

  const posixEscaped = 'git commit -m "say \\"hi ; git push\\""';
  assert.equal(splitShellSegments(posixEscaped).length, 1);
  assert.equal(detectGitPushTargets(posixEscaped, process.cwd()).length, 0);
});

test("validateRepoGates enforces both review and security stamps strictly (including UTF-8 BOM)", () => {
  const { dir, head, gitDir } = createTempGitRepo();
  try {
    // 1. Neither stamp exists
    const res1 = validateRepoGates(dir);
    assert.equal(res1.ok, false);
    assert.match(res1.reason, /CODE REVIEW GATE/);
    assert.match(res1.reason, /SECURITY GATE/);

    // 2. Invalid non-numeric field (null must not coerce to 0)
    fs.writeFileSync(
      path.join(gitDir, "vibe-review-approved.json"),
      JSON.stringify({ commit: head, blockers: null, majors: 0 }),
      "utf8"
    );
    const res2 = validateRepoGates(dir);
    assert.equal(res2.ok, false);
    assert.match(res2.reason, /CODE REVIEW GATE/);

    // 3. Valid review stamp only -> blocked only by security
    fs.writeFileSync(
      path.join(gitDir, "vibe-review-approved.json"),
      "\uFEFF" + JSON.stringify({ commit: head, blockers: 0, majors: 0 }),
      "utf8"
    );
    const res3 = validateRepoGates(dir);
    assert.equal(res3.ok, false);
    assert.doesNotMatch(res3.reason, /CODE REVIEW GATE/);
    assert.match(res3.reason, /SECURITY GATE/);

    // 4. Both valid stamps with UTF-8 BOM -> approved
    fs.writeFileSync(
      path.join(gitDir, "vibe-security-approved.json"),
      "\uFEFF" + JSON.stringify({ commit: head, critical: 0, high: 0 }),
      "utf8"
    );
    const res4 = validateRepoGates({ cwd: os.tmpdir(), gitDir });
    assert.equal(res4.ok, true);

    // 5. New commit invalidates both stamps automatically
    fs.writeFileSync(path.join(dir, "file2.txt"), "change\n", "utf8");
    execFileSync("git", ["add", "."], { cwd: dir });
    execFileSync("git", ["commit", "-q", "-m", "second"], { cwd: dir });
    const res5 = validateRepoGates(dir);
    assert.equal(res5.ok, false);
    assert.match(res5.reason, /CODE REVIEW GATE/);
    assert.match(res5.reason, /SECURITY GATE/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("emitFailClosed respects Antigravity, Claude Code, and git-hook contracts", () => {
  const captured = [];
  const writers = {
    outputJson: (obj) => captured.push(obj),
    writeStderr: (s) => captured.push(s),
  };

  assert.equal(emitFailClosed("antigravity", "boom", writers), 0);
  assert.deepEqual(captured.pop(), { decision: "deny", reason: "boom" });

  assert.equal(emitFailClosed("claude-code", "boom", writers), 0);
  assert.deepEqual(captured.pop(), {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "boom",
    },
  });

  assert.equal(emitFailClosed("git-hook", "boom", writers), 1);
  assert.match(captured.pop(), /boom/);
});

test("protocol evaluators return expected schemas for Antigravity and Claude Code", () => {
  const denyValidator = () => ({ ok: false, reason: "denied-test" });
  const okValidator = () => ({ ok: true, reason: "ok-test" });

  const agDeny = evaluateAntigravityPayload(
    { cwd: process.cwd(), toolCall: { name: "run_command", args: { CommandLine: "git push" } } },
    denyValidator
  );
  assert.deepEqual(agDeny, { decision: "deny", reason: "denied-test" });

  const agPass = evaluateAntigravityPayload(
    { cwd: process.cwd(), toolCall: { name: "run_command", args: { CommandLine: "git status" } } },
    denyValidator
  );
  assert.deepEqual(agPass, { decision: "allow" });

  const claudeOk = evaluateClaudePayload(
    { cwd: process.cwd(), tool_name: "Bash", tool_input: { command: "git push origin main" } },
    okValidator
  );
  assert.deepEqual(claudeOk, {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "ok-test",
    },
  });
});
