# Vibe-Loop Kit — Engenharia com Agentes de IA, Trava de Segurança & CI/CD

Kit pronto para estruturar o desenvolvimento de software assistido por IA com **planejamento antes do código**, **validação visual fora do repositório (Paper.design MCP)**, **roteamento de modelos por risco (`flash` vs. `critico`)**, **trava determinística no `git push`** e **pipeline de CI/CD**.

Funciona com **Google Antigravity (Gemini)**, **Claude Code**, **OpenAI Codex CLI**, **Cursor**, **Windsurf** ou qualquer outro agente de código.

<p align="center">
  <img src="./assets/vibe-loop-flow.gif" alt="Fluxo completo Vibe-Loop + Security Gate + CI/CD" width="540" />
</p>

---

## Como o fluxo funciona

```mermaid
flowchart LR
    A["1. Triagem<br/>Agente_RoadMap (novo)<br/>agente-incrementador (existente)"] --> B["2. Design MCP<br/>Paper.design<br/>3 opções / Antes vs. Depois"]
    B --> C["3. Lote Humano<br/>1 a 3 tasks<br/>10-25 min"]
    C --> D["4. Loop por Tier<br/>flash vs. critico<br/>Contexto isolado"]
    D --> E["5. AppSec + Hook<br/>agent_security (OWASP)<br/>Carimbo HEAD no git push"]
    E --> F["6. Pipeline CI/CD<br/>Build • Lint • Testes<br/>Deploy controlado"]
```

1. **Triagem Arquitetural:** em projeto novo entra a `Agente_RoadMap` (gera `REQUISITOS_MVP.md` e `ROADMAP.md` em ordem de compilação); em projeto existente entra a `agente-incrementador` (auditoria de impacto somente leitura + plano `CHANGES/FEAT-XXX.md`).
2. **Design antes do código *(opcional, com MCP visual)*:** em vez de ficar chutando CSS no código, um subagente leve gera **3 opções** (tela nova) ou **Antes vs. Depois lado a lado** (tela existente) e só sincroniza **1 única vez** para os Design Tokens após sua aprovação.
3. **Execução em lotes curtos + roteamento de Tier:** você aprova o lote (ex.: `TASK-01` a `TASK-03`). Cada task roda com **contexto isolado** no modelo proporcional ao risco (`flash` para CRUD/DTO/sync de UI; `critico` para domínio complexo, migrations e auth), com **auto-escalonamento** após 2 falhas no build.
4. **Trava determinística no `git push`:** um hook bloqueia qualquer `git push` se não existir `.git/vibe-security-approved.json` com o hash exato do `HEAD` atual e `0` vulnerabilidades Críticas/Altas auditadas pela `agent_security`. Qualquer novo commit invalida o carimbo automaticamente.
5. **Fechamento na Pipeline CI/CD:** depois que o push sobe validado localmente, a pipeline executa build, lint, testes automatizados e libera o deploy controlado.

---

## Estrutura do repositório

```text
vibe-loop-kit/
├── assets/
│   └── vibe-loop-flow.gif                            # GIF animado do fluxo completo
├── skills/
│   ├── vibe-loop/SKILL.md                            # Orquestrador mestre (5 fases)
│   ├── Agente_RoadMap/SKILL.md                       # Planejamento Greenfield (Zero-Break Order)
│   ├── agente-incrementador/SKILL.md                 # Evolução Brownfield (auditoria de impacto)
│   └── agent_security/SKILL.md                       # Auditor AppSec (10 pilares OWASP / CWE)
├── plugins/
│   └── vibe-loop-guard/
│       ├── plugin.json                               # Manifesto de plugin (Antigravity)
│       ├── hooks.json                                # Hook PreToolUse (Antigravity)
│       ├── rules/AGENTS.md                           # Regras globais (Paper MCP + Security Gate)
│       └── scripts/security-push-gate.js             # Trava universal (Antigravity + Claude + Git Hook)
└── examples/
    ├── claude-code/settings.snippet.json             # Trecho pronto para ~/.claude/settings.json
    ├── githooks/pre-push                             # Hook Git nativo (Codex CLI / Cursor / Terminal)
    └── github-actions/ci-cd-template.yml             # Template genérico de CI/CD
```

---

## Pré-requisitos

- **Git** instalado
- **Node.js 18+** (usado pelo script `security-push-gate.js`, sem nenhuma dependência externa / `npm install`)
- Um agente de código de sua preferência (**Antigravity/Gemini**, **Claude Code**, **Codex CLI**, **Cursor**, **Windsurf**, etc.)
- *(Opcional)* **Paper.design MCP** configurado se quiser usar a Fase 2 (validação visual no canvas antes do código)

Primeiro, clone este repositório:

```bash
git clone https://github.com/Hasselmann0/DevelopSkills.git
cd DevelopSkills
```

---

## Instalação Passo a Passo (Escolha sua ferramenta)

### 1. Google Antigravity (Gemini)

O Antigravity carrega skills e plugins automaticamente a partir da pasta `~/.gemini/config/`.

#### Windows (PowerShell)
```powershell
# 1. Instalar as 4 skills globalmente
New-Item -ItemType Directory -Force -Path "$HOME\.gemini\config\skills" | Out-Null
Copy-Item -Recurse -Force ".\skills\*" "$HOME\.gemini\config\skills\"

# 2. Instalar o plugin com regras globais + hook PreToolUse de segurança
New-Item -ItemType Directory -Force -Path "$HOME\.gemini\config\plugins" | Out-Null
Copy-Item -Recurse -Force ".\plugins\vibe-loop-guard" "$HOME\.gemini\config\plugins\vibe-loop-guard"
```

#### macOS / Linux
```bash
# 1. Instalar as 4 skills globalmente
mkdir -p ~/.gemini/config/skills ~/.gemini/config/plugins
cp -R ./skills/* ~/.gemini/config/skills/

# 2. Instalar o plugin com regras globais + hook PreToolUse de segurança
cp -R ./plugins/vibe-loop-guard ~/.gemini/config/plugins/vibe-loop-guard
```

Reinicie o Antigravity (ou abra uma nova conversa). O hook `PreToolUse` já passa a interceptar qualquer `git push` executado pelo agente automaticamente.

---

### 2. Claude Code (Anthropic)

O Claude Code lê skills em `~/.claude/skills/`, regras globais em `~/.claude/CLAUDE.md` e hooks `PreToolUse` no `~/.claude/settings.json`.

#### Passo 1 — Copiar skills, regras e script de trava

**macOS / Linux:**
```bash
mkdir -p ~/.claude/skills ~/.claude/hooks
cp -R ./skills/* ~/.claude/skills/
cp ./plugins/vibe-loop-guard/scripts/security-push-gate.js ~/.claude/hooks/security-push-gate.js

# Anexar as regras globais ao CLAUDE.md
cat ./plugins/vibe-loop-guard/rules/AGENTS.md >> ~/.claude/CLAUDE.md
```

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Force -Path "$HOME\.claude\skills", "$HOME\.claude\hooks" | Out-Null
Copy-Item -Recurse -Force ".\skills\*" "$HOME\.claude\skills\"
Copy-Item -Force ".\plugins\vibe-loop-guard\scripts\security-push-gate.js" "$HOME\.claude\hooks\security-push-gate.js"

# Anexar as regras globais ao CLAUDE.md
Get-Content ".\plugins\vibe-loop-guard\rules\AGENTS.md" | Add-Content -Path "$HOME\.claude\CLAUDE.md"
```

#### Passo 2 — Ativar o hook `PreToolUse` no `~/.claude/settings.json`

Mescle o bloco abaixo no seu `~/.claude/settings.json` (veja também [`examples/claude-code/settings.snippet.json`](./examples/claude-code/settings.snippet.json)):

**macOS / Linux:**
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node \"$HOME/.claude/hooks/security-push-gate.js\""
          }
        ]
      }
    ]
  }
}
```

**Windows (substitua `<SEU_USUARIO>`):**
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node \"C:/Users/<SEU_USUARIO>/.claude/hooks/security-push-gate.js\""
          }
        ]
      }
    ]
  }
}
```

O `security-push-gate.js` detecta automaticamente o payload do Claude Code (`tool_name === "Bash"`) e bloqueia o `git push` com `permissionDecision: "deny"` se o carimbo do commit atual não estiver aprovado.

---

### 3. OpenAI Codex CLI

O Codex CLI lê instruções globais em `~/.codex/AGENTS.md` e skills em `~/.codex/skills/` (ou `.agents/skills/` dentro de cada repositório). Para garantir a trava determinística no `git push` tanto no Codex quanto no seu terminal, usamos o **Git Hook nativo `pre-push`**.

#### Passo 1 — Copiar skills, regras e script universal

**macOS / Linux:**
```bash
mkdir -p ~/.codex/skills ~/.vibe-loop/githooks
cp -R ./skills/* ~/.codex/skills/
cat ./plugins/vibe-loop-guard/rules/AGENTS.md >> ~/.codex/AGENTS.md

# Instalar o script + hook Git nativo
cp ./plugins/vibe-loop-guard/scripts/security-push-gate.js ~/.vibe-loop/security-push-gate.js
cp ./examples/githooks/pre-push ~/.vibe-loop/githooks/pre-push
chmod +x ~/.vibe-loop/githooks/pre-push
```

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Force -Path "$HOME\.codex\skills", "$HOME\.vibe-loop\githooks" | Out-Null
Copy-Item -Recurse -Force ".\skills\*" "$HOME\.codex\skills\"
Get-Content ".\plugins\vibe-loop-guard\rules\AGENTS.md" | Add-Content -Path "$HOME\.codex\AGENTS.md"

# Instalar o script + hook Git nativo
Copy-Item -Force ".\plugins\vibe-loop-guard\scripts\security-push-gate.js" "$HOME\.vibe-loop\security-push-gate.js"
Copy-Item -Force ".\examples\githooks\pre-push" "$HOME\.vibe-loop\githooks\pre-push"
```

#### Passo 2 — Ativar o Git Hook `pre-push` (por projeto ou global)

- **Apenas em um projeto específico (recomendado para começar):**
  ```bash
  cd /caminho/do/seu-projeto
  cp ~/.vibe-loop/githooks/pre-push .git/hooks/pre-push
  chmod +x .git/hooks/pre-push
  ```
- **Global em todos os repositórios da máquina:**
  ```bash
  git config --global core.hooksPath ~/.vibe-loop/githooks
  ```

> **Dica:** O Git Hook nativo `pre-push` também funciona em conjunto com Antigravity ou Claude Code como camada extra de proteção — mesmo se você der `git push` manual fora do chat, ele valida o carimbo do `HEAD`.

---

### 4. Cursor, Windsurf, Copilot ou qualquer outra IDE

1. Copie a pasta `skills/` para a raiz do projeto (ex.: `.agents/skills/`) e copie [`plugins/vibe-loop-guard/rules/AGENTS.md`](./plugins/vibe-loop-guard/rules/AGENTS.md) para `AGENTS.md` (ou `.cursor/rules/vibe-loop.mdc`).
2. Ative o **Git Hook nativo `pre-push`** seguindo os mesmos 2 passos da seção do Codex CLI acima.
3. No chat, basta referenciar `@.agents/skills/vibe-loop/SKILL.md` ao disparar o fluxo.

---

## Equivalência de Tiers (`flash` vs. `critico`) por Provedor

A ideia central do `vibe-loop` é **não usar o modelo mais caro para CRUD/boilerplate** e **não economizar modelo em segurança, concorrência ou regras críticas**:

| Tier na Task | Quando usar | Antigravity (Gemini) | Claude Code | OpenAI Codex |
| :--- | :--- | :--- | :--- | :--- |
| **`flash`** | Enums, DTOs, CRUDs, sync de UI aprovada, testes diretos | `Gemini Flash` | `Claude Haiku` / `Sonnet` | Modelo leve / esforço baixo |
| **`critico`** | Domínio complexo, migrations, auth/JWT, concorrência, `agent_security` | `inherit` (melhor modelo High) | `Claude Opus` / `Sonnet Thinking` | Modelo principal / raciocínio alto |

*(Se o seu agente não trocar de modelo automaticamente em subagentes, mantenha o mesmo princípio: rode tasks simples em sessão rápida e abra uma sessão limpa no modelo mais forte para tasks marcadas como `critico` e para a auditoria final da `agent_security`.)*

---

## Como disparar e usar no dia a dia

### Projeto novo (Greenfield)
```text
Rode o vibe-loop: leia meus requisitos em @requisitos.md, faça o diagnóstico arquitetural (Fase 1) e aguarde minhas respostas antes de gerar o REQUISITOS_MVP.md e o ROADMAP.md.
```

### Projeto já existente (Brownfield)
```text
Rode o vibe-loop: quero adicionar [descreva a feature]. Faça primeiro a auditoria de impacto (agente-incrementador), valide visualmente no Paper se houver UI e gere o plano CHANGES/FEAT-XXX.md antes de editar código.
```

### Executar um lote controlado
```text
Rode o vibe-loop: execute apenas da TASK-01 até a TASK-03 respeitando o Tier de cada task com contexto isolado, rode o checkpoint de build/testes de cada uma e pare para minha revisão.
```

### Rodar a auditoria de segurança e liberar o `git push`
```text
Rode a Fase 5 do vibe-loop: dispare a agent_security em contexto limpo sobre o git diff completo, corrija qualquer vulnerabilidade Crítica ou Alta e grave o carimbo .git/vibe-security-approved.json para o HEAD atual.
```

---

## Como testar a trava do `git push` em 10 segundos

Dentro de qualquer repositório Git com pelo menos 1 commit (sem o carimbo `.git/vibe-security-approved.json`), rode:

```bash
node ~/.vibe-loop/security-push-gate.js --git-hook
```

Saída esperada (exit code `1`, bloqueando o push):
```text
BLOQUEADO PELO SECURITY GATE (vibe-loop-guard): Nenhum carimbo de segurança encontrado para o commit a1b2c3d. Execute a skill agent_security (Tier critico) sobre o git diff...
```

Se você fizer um novo commit depois de aprovado, o hash do `HEAD` muda e o script bloqueia novamente até a nova auditoria passar.

---

## Fechando o ciclo com CI/CD

Depois que o hook local libera o `git push`, a pipeline no servidor garante que nada quebre em ambiente limpo. Você pode usar o template genérico em [`examples/github-actions/ci-cd-template.yml`](./examples/github-actions/ci-cd-template.yml):

1. Copie `examples/github-actions/ci-cd-template.yml` para `.github/workflows/ci-cd.yml` no seu repositório.
2. Adapte os comandos de `lint`, `build` e `test` para a sua stack (`.NET`, `Node/TypeScript`, `Python`, `Java`, etc.).
3. Configure o segredo de deploy (ex.: `DEPLOY_HOOK_URL` ou credenciais da sua cloud) em **Settings → Secrets and variables → Actions** e proteja a branch `main` exigindo o status verde do job `ci-validate`.

---

## Licença

MIT — sinta-se livre para usar, adaptar para a sua stack e melhorar o fluxo.
