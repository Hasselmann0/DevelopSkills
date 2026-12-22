#!/usr/bin/env node
"use strict";

/**
 * Vibe-Loop Security Push Gate (Universal)
 *
 * Bloqueia `git push` se não existir `.git/vibe-security-approved.json`
 * com `commit === git rev-parse HEAD`, `critical === 0` e `high === 0`.
 *
 * Modos suportados automaticamente:
 *   1. Antigravity / Gemini (PreToolUse JSON com `toolCall.name === "run_command"`)
 *   2. Claude Code (PreToolUse JSON com `tool_name === "Bash"`)
 *   3. Git Hook nativo / Codex CLI / Cursor / Terminal (`node security-push-gate.js --git-hook`)
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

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

function splitShellSegments(commandLine) {
  const segments = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let escapeNext = false;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];

    if (escapeNext) {
      current += ch;
      escapeNext = false;
      continue;
    }

    if (ch === "\\" && inDouble) {
      current += ch;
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
      current += ch;
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === ";" || ch === "\n" || ch === "\r") {
        if (current.trim()) segments.push(current.trim());
        current = "";
        continue;
      }
      if ((ch === "&" && next === "&") || (ch === "|" && next === "|")) {
        if (current.trim()) segments.push(current.trim());
        current = "";
        i++;
        continue;
      }
      if (ch === "|") {
        if (current.trim()) segments.push(current.trim());
        current = "";
        continue;
      }
    }

    current += ch;
  }

  if (current.trim()) segments.push(current.trim());
  return segments;
}

function tokenize(segment) {
  const tokens = [];
  const regex = /"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = regex.exec(segment)) !== null) {
    if (match[1] !== undefined) tokens.push(match[1]);
    else if (match[2] !== undefined) tokens.push(match[2]);
    else tokens.push(match[3]);
  }
  return tokens;
}

function detectGitPush(commandLine, initialCwd) {
  const segments = splitShellSegments(commandLine);
  let activeCwd = initialCwd;

  for (const segment of segments) {
    const tokens = tokenize(segment);
    if (tokens.length === 0) continue;

    const firstLower = tokens[0].toLowerCase();
    if ((firstLower === "cd" || firstLower === "set-location" || firstLower === "sl") && tokens[1]) {
      const target = tokens[1] === "-Path" && tokens[2] ? tokens[2] : tokens[1];
      if (target && !target.startsWith("-")) {
        activeCwd = activeCwd ? path.resolve(activeCwd, target) : path.resolve(target);
      }
      continue;
    }

    let idx = 0;
    while (idx < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx])) {
      idx++;
    }
    if (idx >= tokens.length) continue;

    const bin = path.basename(tokens[idx]).toLowerCase();
    if (bin !== "git" && bin !== "git.exe") continue;

    idx++;
    let gitCwd = activeCwd;

    const optionsWithValue = new Set([
      "-c",
      "-C",
      "--git-dir",
      "--work-tree",
      "--namespace",
      "--super-prefix",
      "--config-env",
    ]);

    while (idx < tokens.length && tokens[idx].startsWith("-")) {
      const opt = tokens[idx];
      if (opt === "-C" && tokens[idx + 1]) {
        gitCwd = gitCwd ? path.resolve(gitCwd, tokens[idx + 1]) : path.resolve(tokens[idx + 1]);
        idx += 2;
        continue;
      }
      if (opt.startsWith("-C") && opt.length > 2) {
        const dir = opt.slice(2);
        gitCwd = gitCwd ? path.resolve(gitCwd, dir) : path.resolve(dir);
        idx++;
        continue;
      }
      if (optionsWithValue.has(opt)) {
        idx += 2;
        continue;
      }
      idx++;
    }

    if (idx < tokens.length && tokens[idx].toLowerCase() === "push") {
      return { isPush: true, repoCwd: gitCwd };
    }
  }

  return { isPush: false, repoCwd: activeCwd };
}

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function validateRepoStamp(repoCwd) {
  let gitDir;
  let headHash;
  try {
    const rawGitDir = runGit(["rev-parse", "--git-dir"], repoCwd);
    gitDir = path.isAbsolute(rawGitDir) ? rawGitDir : path.resolve(repoCwd, rawGitDir);
    headHash = runGit(["rev-parse", "HEAD"], repoCwd);
  } catch {
    return {
      ok: false,
      reason:
        "BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): Não foi possível verificar o repositório Git/HEAD antes do git push. Confirme o diretório e rode a auditoria agent_security antes de enviar código.",
    };
  }

  const shortHash = headHash.slice(0, 7);
  const stampPath = path.join(gitDir, "vibe-security-approved.json");

  if (!fs.existsSync(stampPath)) {
    return {
      ok: false,
      reason: `BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): Nenhum carimbo de segurança encontrado para o commit ${shortHash}. Execute a skill agent_security (Tier critico) sobre o git diff, zere vulnerabilidades Críticas/Altas e grave ${stampPath} com { "commit": "${headHash}", "approvedAt": "<ISO>", "critical": 0, "high": 0, "summary": "..." } antes de dar git push.`,
    };
  }

  let stamp;
  try {
    const rawStamp = fs.readFileSync(stampPath, "utf8").replace(/^\uFEFF/, "");
    stamp = JSON.parse(rawStamp);
  } catch {
    return {
      ok: false,
      reason: `BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): O arquivo ${stampPath} está inválido ou corrompido. Rode a skill agent_security novamente para o commit ${shortHash}.`,
    };
  }

  if (!stamp || typeof stamp !== "object" || Array.isArray(stamp)) {
    return {
      ok: false,
      reason: `BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): O arquivo ${stampPath} não contém um objeto JSON válido. Rode a skill agent_security novamente para o commit ${shortHash}.`,
    };
  }

  if (stamp.commit !== headHash) {
    const prevShort = typeof stamp.commit === "string" ? stamp.commit.slice(0, 7) : "desconhecido";
    return {
      ok: false,
      reason: `BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): O carimbo de segurança é de um commit anterior (${prevShort}), mas o HEAD atual é ${shortHash}. Houve novos commits após a auditoria — rode a skill agent_security novamente antes do git push.`,
    };
  }

  if (
    typeof stamp.critical !== "number" ||
    typeof stamp.high !== "number" ||
    stamp.critical !== 0 ||
    stamp.high !== 0
  ) {
    return {
      ok: false,
      reason: `BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): A auditoria do commit ${shortHash} ainda reporta vulnerabilidades impeditivas ou campos inválidos (critical=${stamp.critical}, high=${stamp.high}). Corrija todos os achados Críticos e Altos e re-audite antes do git push.`,
    };
  }

  return {
    ok: true,
    reason: `Security Gate aprovado (agent_security OK para o commit ${shortHash}).`,
  };
}

function runGitHookMode() {
  const result = validateRepoStamp(process.cwd());
  if (!result.ok) {
    process.stderr.write("\n" + result.reason + "\n\n");
    process.exit(1);
  }
  process.stderr.write("✓ " + result.reason + "\n");
  process.exit(0);
}

function handleClaudeCode(payload) {
  const toolName = String(payload.tool_name || "").toLowerCase();
  if (toolName !== "bash") {
    process.exit(0);
  }

  const commandLine = payload?.tool_input?.command || "";
  if (!commandLine) {
    process.exit(0);
  }

  const baseCwd = payload?.cwd || process.cwd();
  const { isPush, repoCwd } = detectGitPush(commandLine, baseCwd);
  if (!isPush) {
    process.exit(0);
  }

  const result = validateRepoStamp(repoCwd);
  if (!result.ok) {
    outputJson({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: result.reason,
      },
    });
    process.exit(0);
  }

  outputJson({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: result.reason,
    },
  });
  process.exit(0);
}

function handleAntigravity(payload) {
  const passThrough = () => {
    if (payload?.toolCall?.args?.BypassSandbox) {
      outputJson({ decision: "ask" });
    } else {
      outputJson({ decision: "allow" });
    }
  };

  const toolName = payload?.toolCall?.name || "";
  if (toolName !== "run_command") {
    passThrough();
    return;
  }

  const commandLine = payload?.toolCall?.args?.CommandLine || "";
  if (!commandLine) {
    passThrough();
    return;
  }

  const baseCwd =
    payload?.cwd ||
    (Array.isArray(payload?.workspacePaths) && payload.workspacePaths[0]) ||
    process.cwd();

  const { isPush, repoCwd } = detectGitPush(commandLine, baseCwd);
  if (!isPush) {
    passThrough();
    return;
  }

  const result = validateRepoStamp(repoCwd);
  if (!result.ok) {
    outputJson({ decision: "deny", reason: result.reason });
    return;
  }

  outputJson({ decision: "ask", reason: result.reason });
}

function main() {
  if (process.argv.includes("--git-hook")) {
    runGitHookMode();
    return;
  }

  const raw = readStdin();
  if (!raw.trim()) {
    outputJson({ decision: "ask" });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    outputJson({ decision: "ask" });
    return;
  }

  // Claude Code PreToolUse payload uses `tool_name` + `tool_input`
  if (typeof payload.tool_name === "string") {
    handleClaudeCode(payload);
    return;
  }

  // Antigravity / Gemini PreToolUse payload uses `toolCall`
  handleAntigravity(payload);
}

main();
