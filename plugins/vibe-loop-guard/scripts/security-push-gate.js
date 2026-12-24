#!/usr/bin/env node
"use strict";

/**
 * Vibe-Loop Quality & Security Push Gate (Universal)
 *
 * Bloqueia `git push` se não existirem AMBOS os carimbos válidos para o commit `HEAD` atual:
 *   1. `.git/vibe-review-approved.json`   (`commit === HEAD`, `blockers === 0`, `majors === 0`)
 *   2. `.git/vibe-security-approved.json` (`commit === HEAD`, `critical === 0`, `high === 0`)
 *
 * Modos suportados automaticamente:
 *   1. Antigravity / Gemini (PreToolUse JSON com `toolCall.name === "run_command"`)
 *   2. Claude Code (PreToolUse JSON com `tool_name === "Bash"`)
 *   3. Git Hook nativo / Codex CLI / Cursor / Terminal (`node security-push-gate.js --git-hook`)
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const GIT_GLOBAL_OPTIONS_WITH_VALUE = new Set([
  "-c",
  "-C",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
]);

const CHANGE_DIR_COMMANDS = new Set(["cd", "set-location", "sl", "pushd"]);
const CHANGE_DIR_SKIP_FLAGS = new Set(["-path", "-literalpath", "/d", "--"]);
const TRANSPARENT_WRAPPERS = new Set(["env", "command", "&"]);

const GATE_SPECS = [
  {
    label: "CODE REVIEW GATE",
    skillName: "agent_reviewer",
    fileName: "vibe-review-approved.json",
    zeroFields: ["blockers", "majors"],
  },
  {
    label: "SECURITY GATE",
    skillName: "agent_security",
    fileName: "vibe-security-approved.json",
    zeroFields: ["critical", "high"],
  },
];

function readStdin() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function outputJson(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function looksLikeWindowsPath(text) {
  return /^[A-Za-z]:\\/.test(text) || /^\\\\/.test(text) || /^[^"\\]+\\[^"]/.test(text);
}

function hasOddTrailingBackslashes(text, idx) {
  let count = 0;
  for (let j = idx; j >= 0 && text[j] === "\\"; j--) count++;
  return count % 2 === 1;
}

function shouldEscapeQuoteInDouble(text, idx, quoteBuffer, allowBackslashEscape) {
  if (!allowBackslashEscape || text[idx] !== "\\") return false;
  if (text[idx + 1] !== '"') return false;
  if (!hasOddTrailingBackslashes(text, idx)) return false;
  return !looksLikeWindowsPath(quoteBuffer);
}

function splitShellSegments(commandLine, allowBackslashEscape = true) {
  const segments = [];
  let current = "";
  let quoteBuffer = "";
  let inSingle = false;
  let inDouble = false;
  let escapeNext = false;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];

    if (escapeNext) {
      current += ch;
      if (inDouble) quoteBuffer += ch;
      escapeNext = false;
      continue;
    }

    if (inDouble && shouldEscapeQuoteInDouble(commandLine, i, quoteBuffer, allowBackslashEscape)) {
      current += ch;
      quoteBuffer += ch;
      escapeNext = true;
      continue;
    }

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      quoteBuffer = "";
      current += ch;
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === ";" || ch === "\n" || ch === "\r" || ch === "|" || ch === "&" || ch === "(" || ch === ")") {
        if (current.trim()) segments.push(current.trim());
        current = "";
        if ((ch === "|" && next === "|") || (ch === "&" && next === "&")) i++;
        continue;
      }
    }

    current += ch;
    if (inDouble) quoteBuffer += ch;
  }

  if ((inDouble || inSingle) && allowBackslashEscape) {
    return splitShellSegments(commandLine, false);
  }

  if (current.trim()) segments.push(current.trim());
  return segments;
}

function tokenize(segment, allowBackslashEscape = true) {
  const tokens = [];
  let current = "";
  let quoteBuffer = "";
  let hasToken = false;
  let inSingle = false;
  let inDouble = false;
  let escapeNext = false;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];

    if (escapeNext) {
      current += ch;
      if (inDouble) quoteBuffer += ch;
      hasToken = true;
      escapeNext = false;
      continue;
    }

    if (inDouble && shouldEscapeQuoteInDouble(segment, i, quoteBuffer, allowBackslashEscape)) {
      escapeNext = true;
      hasToken = true;
      continue;
    }

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      hasToken = true;
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      quoteBuffer = "";
      hasToken = true;
      continue;
    }

    if (!inSingle && !inDouble && /\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = "";
        hasToken = false;
      }
      continue;
    }

    current += ch;
    if (inDouble) quoteBuffer += ch;
    hasToken = true;
  }

  if ((inDouble || inSingle) && allowBackslashEscape) {
    return tokenize(segment, false);
  }

  if (hasToken) tokens.push(current);
  return tokens;
}

function resolveChangeDir(tokens, activeCwd) {
  if (tokens.length < 2) return null;
  const cmd = tokens[0].toLowerCase();
  if (!CHANGE_DIR_COMMANDS.has(cmd)) return null;

  let idx = 1;
  while (idx < tokens.length && CHANGE_DIR_SKIP_FLAGS.has(tokens[idx].toLowerCase())) {
    idx++;
  }
  const target = tokens[idx];
  if (!target || target.startsWith("-")) return null;
  return activeCwd ? path.resolve(activeCwd, target) : path.resolve(target);
}

function resolvePathFrom(baseDir, targetPath) {
  return baseDir ? path.resolve(baseDir, targetPath) : path.resolve(targetPath);
}

function parseLeadingEnvAndWrappers(tokens) {
  let idx = 0;
  let envGitDir = null;

  while (idx < tokens.length) {
    const token = tokens[idx];
    const envMatch = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(token);
    if (envMatch) {
      if (envMatch[1] === "GIT_DIR" && envMatch[2]) {
        envGitDir = envMatch[2];
      }
      idx++;
      continue;
    }

    const lower = token.toLowerCase();
    if (TRANSPARENT_WRAPPERS.has(lower)) {
      idx++;
      while (idx < tokens.length && tokens[idx].startsWith("-") && lower !== "&") {
        idx++;
      }
      continue;
    }

    break;
  }

  return { idx, envGitDir };
}

function parseGitSegment(tokens, activeCwd) {
  const { idx: startIdx, envGitDir } = parseLeadingEnvAndWrappers(tokens);
  if (startIdx >= tokens.length) return null;

  const bin = path.basename(tokens[startIdx]).toLowerCase();
  if (bin !== "git" && bin !== "git.exe") return null;

  let idx = startIdx + 1;
  let gitCwd = activeCwd;
  let explicitGitDir = envGitDir ? resolvePathFrom(activeCwd, envGitDir) : null;

  while (idx < tokens.length && tokens[idx].startsWith("-")) {
    const opt = tokens[idx];
    if (opt === "-C" && tokens[idx + 1]) {
      gitCwd = resolvePathFrom(gitCwd, tokens[idx + 1]);
      idx += 2;
      continue;
    }
    if (opt.startsWith("-C") && opt.length > 2) {
      gitCwd = resolvePathFrom(gitCwd, opt.slice(2));
      idx++;
      continue;
    }
    if (opt === "--git-dir" && tokens[idx + 1]) {
      explicitGitDir = resolvePathFrom(gitCwd, tokens[idx + 1]);
      idx += 2;
      continue;
    }
    if (opt.startsWith("--git-dir=")) {
      const dirVal = opt.slice("--git-dir=".length);
      if (dirVal) explicitGitDir = resolvePathFrom(gitCwd, dirVal);
      idx++;
      continue;
    }
    if (opt.includes("=")) {
      idx++;
      continue;
    }
    idx += GIT_GLOBAL_OPTIONS_WITH_VALUE.has(opt) ? 2 : 1;
  }

  if (idx < tokens.length && tokens[idx].toLowerCase() === "push") {
    return { cwd: gitCwd, gitDir: explicitGitDir };
  }
  return null;
}

function detectGitPushTargets(commandLine, initialCwd) {
  const segments = splitShellSegments(commandLine);
  let activeCwd = initialCwd;
  const targets = [];

  for (const segment of segments) {
    const tokens = tokenize(segment);
    if (tokens.length === 0) continue;

    const nextCwd = resolveChangeDir(tokens, activeCwd);
    if (nextCwd) {
      activeCwd = nextCwd;
      continue;
    }

    const target = parseGitSegment(tokens, activeCwd);
    if (target !== null) {
      targets.push(target);
    }
  }

  return targets;
}

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function buildExamplePayload(headHash, zeroFields) {
  const zeroPart = zeroFields.map((f) => `"${f}": 0`).join(", ");
  return `{ "commit": "${headHash}", "approvedAt": "<ISO>", ${zeroPart}, "summary": "..." }`;
}

function validateSingleStamp({ label, skillName, stampPath, headHash, shortHash, zeroFields }) {
  if (!fs.existsSync(stampPath)) {
    const examplePayload = buildExamplePayload(headHash, zeroFields);
    return `${label}: Nenhum carimbo encontrado para o commit ${shortHash}. Execute a skill ${skillName} (Tier critico) sobre o git diff e grave ${stampPath} com ${examplePayload}.`;
  }

  let stamp;
  try {
    const rawStamp = fs.readFileSync(stampPath, "utf8").replace(/^\uFEFF/, "");
    stamp = JSON.parse(rawStamp);
  } catch {
    return `${label}: O arquivo ${stampPath} está inválido ou corrompido. Rode a skill ${skillName} novamente para o commit ${shortHash}.`;
  }

  if (!stamp || typeof stamp !== "object" || Array.isArray(stamp)) {
    return `${label}: O arquivo ${stampPath} não contém um objeto JSON válido. Rode a skill ${skillName} novamente para o commit ${shortHash}.`;
  }

  if (stamp.commit !== headHash) {
    const prevShort =
      typeof stamp.commit === "string" ? stamp.commit.slice(0, 7) : "desconhecido";
    return `${label}: O carimbo é de um commit anterior (${prevShort}), mas o HEAD atual é ${shortHash}. Houve novos commits após a auditoria — rode a skill ${skillName} novamente.`;
  }

  const failingFields = zeroFields.filter(
    (field) => typeof stamp[field] !== "number" || stamp[field] !== 0
  );
  if (failingFields.length > 0) {
    const details = failingFields.map((f) => `${f}=${stamp[f]}`).join(", ");
    return `${label}: A auditoria do commit ${shortHash} ainda reporta achados impeditivos (${details}). Corrija todos e re-audite com ${skillName}.`;
  }

  return null;
}

function normalizeTarget(target) {
  if (typeof target === "string") {
    return { cwd: target, gitDir: null };
  }
  return { cwd: target?.cwd || process.cwd(), gitDir: target?.gitDir || null };
}

function validateRepoGates(rawTarget) {
  const { cwd, gitDir: explicitGitDir } = normalizeTarget(rawTarget);
  let gitDir;
  let headHash;

  try {
    if (explicitGitDir) {
      gitDir = explicitGitDir;
      headHash = runGit(["--git-dir", gitDir, "rev-parse", "HEAD"], cwd);
    } else {
      const rawGitDir = runGit(["rev-parse", "--git-dir"], cwd);
      gitDir = resolvePathFrom(cwd, rawGitDir);
      headHash = runGit(["rev-parse", "HEAD"], cwd);
    }
  } catch {
    return {
      ok: false,
      reason:
        "BLOQUEADO PELO QUALITY & SECURITY GATE (vibe-loop-guard): Não foi possível verificar o repositório Git/HEAD antes do git push. Confirme o diretório e rode agent_reviewer + agent_security antes de enviar código.",
    };
  }

  const shortHash = headHash.slice(0, 7);
  const errors = [];

  for (const spec of GATE_SPECS) {
    const error = validateSingleStamp({
      label: spec.label,
      skillName: spec.skillName,
      stampPath: path.join(gitDir, spec.fileName),
      headHash,
      shortHash,
      zeroFields: spec.zeroFields,
    });
    if (error) errors.push(error);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      reason: `BLOQUEADO PELO VIBE-LOOP-GUARD antes do git push:\n- ${errors.join("\n- ")}`,
    };
  }

  return {
    ok: true,
    reason: `Quality & Security Gates aprovados (agent_reviewer + agent_security OK para o commit ${shortHash}).`,
  };
}

function validateAllTargets(targets) {
  const seen = new Set();
  let lastOkReason = "";

  for (const rawTarget of targets) {
    const normalized = normalizeTarget(rawTarget);
    const key = `${normalized.cwd}::${normalized.gitDir || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const result = validateRepoGates(normalized);
    if (!result.ok) return result;
    lastOkReason = result.reason;
  }

  return { ok: true, reason: lastOkReason };
}

function buildClaudeResponse(decision, reason) {
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: decision,
      permissionDecisionReason: reason,
    },
  };
}

function emitFailClosed(mode, message, writers = {}) {
  const writeJson = writers.outputJson || outputJson;
  const writeStderr = writers.writeStderr || ((s) => process.stderr.write(s));

  if (mode === "git-hook") {
    writeStderr("\n" + message + "\n\n");
    return 1;
  }
  if (mode === "claude-code") {
    writeJson(buildClaudeResponse("deny", message));
    return 0;
  }
  writeJson({ decision: "deny", reason: message });
  return 0;
}

function evaluateClaudePayload(payload, validator = validateAllTargets) {
  const toolName = String(payload.tool_name || "").toLowerCase();
  if (toolName !== "bash") return null;

  const commandLine = payload?.tool_input?.command || "";
  if (!commandLine) return null;

  const targets = detectGitPushTargets(commandLine, payload?.cwd || process.cwd());
  if (targets.length === 0) return null;

  const result = validator(targets);
  return buildClaudeResponse(result.ok ? "ask" : "deny", result.reason);
}

function evaluateAntigravityPayload(payload, validator = validateAllTargets) {
  const passThrough = () => ({
    decision: payload?.toolCall?.args?.BypassSandbox ? "ask" : "allow",
  });

  if ((payload?.toolCall?.name || "") !== "run_command") {
    return passThrough();
  }

  const commandLine = payload?.toolCall?.args?.CommandLine || "";
  if (!commandLine) {
    return passThrough();
  }

  const baseCwd =
    payload?.cwd ||
    (Array.isArray(payload?.workspacePaths) && payload.workspacePaths[0]) ||
    process.cwd();

  const targets = detectGitPushTargets(commandLine, baseCwd);
  if (targets.length === 0) {
    return passThrough();
  }

  const result = validator(targets);
  return { decision: result.ok ? "ask" : "deny", reason: result.reason };
}

function runCli(argv = process.argv, rawStdin = null) {
  let activeMode = argv.includes("--git-hook") ? "git-hook" : "antigravity";

  try {
    if (activeMode === "git-hook") {
      const result = validateRepoGates(process.cwd());
      if (!result.ok) {
        process.stderr.write("\n" + result.reason + "\n\n");
        return 1;
      }
      process.stderr.write("✓ " + result.reason + "\n");
      return 0;
    }

    const raw = rawStdin !== null ? rawStdin : readStdin();
    if (!raw.trim()) {
      outputJson({ decision: "ask" });
      return 0;
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      outputJson({ decision: "ask" });
      return 0;
    }

    if (typeof payload?.tool_name === "string") {
      activeMode = "claude-code";
      const response = evaluateClaudePayload(payload);
      if (response) outputJson(response);
      return 0;
    }

    const response = evaluateAntigravityPayload(payload);
    outputJson(response);
    return 0;
  } catch (err) {
    const msg = `BLOQUEADO PELO VIBE-LOOP-GUARD (erro interno fail-closed): ${err?.message || "falha inesperada"}`;
    return emitFailClosed(activeMode, msg);
  }
}

if (require.main === module) {
  const exitCode = runCli();
  if (exitCode !== 0) process.exit(exitCode);
}

module.exports = {
  splitShellSegments,
  tokenize,
  resolveChangeDir,
  parseGitSegment,
  detectGitPushTargets,
  validateSingleStamp,
  validateRepoGates,
  validateAllTargets,
  emitFailClosed,
  evaluateClaudePayload,
  evaluateAntigravityPayload,
  runCli,
};
