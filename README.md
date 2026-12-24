# Vibe-Loop Kit — Engenharia com Agentes de IA, Code Review, Segurança & CI/CD

Kit pronto para estruturar o desenvolvimento de software assistido por IA em **6 fases controladas**: **planejamento antes do código**, **validação visual fora do repositório (Paper.design MCP)**, **roteamento de modelos em 3 níveis (`simples` / `medio` / `critico`)**, **gate de Code Review em loop Ping-Pong (`agent_reviewer`)**, **gate de Segurança (`agent_security`) com trava determinística dupla no `git push`** e **pipeline de CI/CD**.

Funciona com **Google Antigravity (Gemini)**, **Claude Code**, **OpenAI Codex CLI**, **Cursor**, **Windsurf** ou qualquer outro agente de código.

<p align="center">
  <img src="./assets/vibe-loop-flow.gif" alt="Fluxo completo Vibe-Loop + Quality & Security Gate + CI/CD" width="540" />
</p>

---

## Como o fluxo funciona (6 Fases + CI/CD)

```mermaid
flowchart LR
    A["1. Triagem<br/>Agente_RoadMap (novo)<br/>agente-incrementador (existente)"] --> B["2. Design MCP<br/>Paper.design<br/>3 opções / Antes vs. Depois"]
    B --> C["3. Lote Humano<br/>1 a 3 tasks<br/>10-25 min"]
    C --> D["4. Loop por Tier<br/>simples • medio • critico<br/>Contexto isolado"]
    D --> E["5. Code Review<br/>agent_reviewer (somente leitura)<br/>Ping-Pong máx. 3 rodadas"]
    E --> F["6. AppSec + Hook Duplo<br/>agent_security (OWASP)<br/>Carimbos Review + Sec no HEAD"]
    F --> G["7. Pipeline CI/CD<br/>Build • Lint • Testes<br/>Deploy controlado"]
```

1. **Triagem Arquitetural:** em projeto novo entra a `Agente_RoadMap` (gera `REQUISITOS_MVP.md` e `ROADMAP.md` em ordem de compilação); em projeto existente entra a `agente-incrementador` (auditoria de impacto somente leitura + plano `CHANGES/FEAT-XXX.md`).
2. **Design antes do código *(opcional, com MCP visual)*:** em vez de ficar chutando CSS no código, um subagente leve gera **3 opções** (tela nova) ou **Antes vs. Depois lado a lado** (tela existente) e só sincroniza **1 única vez** para os Design Tokens após sua aprovação.
3. **Seleção humana de lotes:** você escolhe quais tasks executar (ex.: `TASK-01` a `TASK-03`), ou quais prefere fazer manualmente.
4. **Execução com roteamento de Tier em 3 níveis & contexto isolado:** cada task roda em subagente limpo no modelo proporcional ao risco (`simples` para boilerplate/CRUD/DTO/sync de UI; `medio` para regras de negócio e integrações intermediárias; `critico` para planejamento, domínio complexo, migrations e auth), com **auto-escalonamento** progressivo (`simples` → `medio` → `critico`) após 2 falhas no build.
5. **Gate de Code Review em Loop Ping-Pong (`agent_reviewer`):** um subagente **somente leitura** revisa o `git diff` inteiro em 6 pilares (Clean Code, SOLID, desacoplamento, aderência arquitetural, DRY/KISS/YAGNI, performance e testes). Se houver `BLOCKER` ou `MAJOR`, devolve tarefas `FIX-REV-XX` ao subagente Desenvolvedor até zerar (**limite de 3 rodadas** antes de escalar ao humano) e grava `.git/vibe-review-approved.json`.
6. **Gate de Segurança (`agent_security`) + Trava Dupla no `git push`:** um subagente auditor isolado checa 10 pilares OWASP/CWE sobre o código já refatorado e grava `.git/vibe-security-approved.json` com `0` Críticas e `0` Altas. Um hook determinístico bloqueia qualquer `git push` sem **ambos os carimbos válidos para o hash exato do `HEAD` atual** — qualquer novo commit invalida os carimbos automaticamente.
7. **Fechamento na Pipeline CI/CD:** depois que o push sobe validado localmente, a pipeline executa build, lint, testes automatizados e libera o deploy controlado.

---

## Estrutura do repositório

```text
DevelopSkills/
├── assets/
│   └── vibe-loop-flow.gif                            # GIF animado do fluxo
├── skills/
│   ├── vibe-loop/SKILL.md                            # Orquestrador mestre (6 fases)
│   ├── Agente_RoadMap/SKILL.md                       # Planejamento Greenfield (Zero-Break Order)
│   ├── agente-incrementador/SKILL.md                 # Evolução Brownfield (auditoria de impacto)
│   ├── agent_reviewer/SKILL.md                       # Code Reviewer somente leitura (6 pilares + Ping-Pong)
│   └── agent_security/SKILL.md                       # Auditor AppSec (10 pilares OWASP / CWE)
├── plugins/
│   └── vibe-loop-guard/
│       ├── plugin.json                               # Manifesto de plugin (Antigravity)
│       ├── hooks.json                                # Hook PreToolUse (Antigravity)
│       ├── rules/AGENTS.md                           # Regras globais (Paper MCP + Review + Security Gates)
│       └── scripts/
│           ├── security-push-gate.js                 # Trava dupla universal (Antigravity + Claude + Git Hook)
│           └── security-push-gate.test.js            # Suíte unitária zero-dependência (node:test)
└── examples/
    ├── claude-code/settings.snippet.json             # Trecho pronto para ~/.claude/settings.json
    ├── githooks/pre-push                             # Hook Git nativo (Codex CLI / Cursor / Terminal)
    └── github-actions/ci-cd-template.yml             # Template genérico de CI/CD (least-privilege)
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
# 1. Instalar as 5 skills globalmente
New-Item -ItemType Directory -Force -Path "$HOME\.gemini\config\skills" | Out-Null
Copy-Item -Recurse -Force ".\skills\*" "$HOME\.gemini\config\skills\"

# 2. Instalar o plugin com regras globais + hook PreToolUse (Code Review + Segurança)
New-Item -ItemType Directory -Force -Path "$HOME\.gemini\config\plugins" | Out-Null
Copy-Item -Recurse -Force ".\plugins\vibe-loop-guard" "$HOME\.gemini\config\plugins\vibe-loop-guard"
```

#### macOS / Linux
```bash
# 1. Instalar as 5 skills globalmente
mkdir -p ~/.gemini/config/skills ~/.gemini/config/plugins
cp -R ./skills/* ~/.gemini/config/skills/

# 2. Instalar o plugin com regras globais + hook PreToolUse (Code Review + Segurança)
cp -R ./plugins/vibe-loop-guard ~/.gemini/config/plugins/vibe-loop-guard
```

Reinicie o Antigravity (ou abra uma nova conversa). O hook `PreToolUse` já passa a interceptar qualquer `git push` executado pelo agente exigindo ambos os carimbos (`agent_reviewer` + `agent_security`).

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

O `security-push-gate.js` detecta automaticamente o payload do Claude Code (`tool_name === "Bash"`) e bloqueia o `git push` com `permissionDecision: "deny"` se qualquer um dos dois carimbos do commit atual estiver ausente ou desatualizado.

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

> **Dica:** O Git Hook nativo `pre-push` também funciona em conjunto com Antigravity ou Claude Code como camada extra de proteção — mesmo se você der `git push` manual fora do chat, ele valida os carimbos do `HEAD`. *(Como qualquer hook client-side pode ser ignorado com `--no-verify`, mantenha Branch Protection + CI/CD no servidor como camada complementar.)*

---

### 4. Cursor, Windsurf, Copilot ou qualquer outra IDE

1. Copie a pasta `skills/` para a raiz do projeto (ex.: `.agents/skills/`) e copie [`plugins/vibe-loop-guard/rules/AGENTS.md`](./plugins/vibe-loop-guard/rules/AGENTS.md) para `AGENTS.md` (ou `.cursor/rules/vibe-loop.mdc`).
2. Ative o **Git Hook nativo `pre-push`** seguindo os mesmos 2 passos da seção do Codex CLI acima.
3. No chat, basta referenciar `@.agents/skills/vibe-loop/SKILL.md` ao disparar o fluxo.

---

## Equivalência de Tiers em 3 Níveis (`simples` / `medio` / `critico`) por Provedor

A ideia central do `vibe-loop` é **usar o modelo econômico em tarefas simples**, **um modelo intermediário em tarefas médias** e **reservar o modelo de raciocínio avançado para planejamento, domínio crítico, Code Review e segurança**:

| Tier na Task | Quando usar | Antigravity (Gemini) | Claude Code | OpenAI Codex |
| :--- | :--- | :--- | :--- | :--- |
| **`simples`** | Enums, DTOs, CRUDs, sync de UI aprovada, Paper MCP, testes diretos, `FIX-REV` simples | `Gemini Helium (Medium)` | `Claude Haiku` | Modelo leve / esforço baixo |
| **`medio`** | Regras de negócio padrão, validações compostas, integrações moderadas, estado/lógica intermediária | `Gemini Helium (High)` | `Claude Sonnet` | Modelo padrão / esforço médio |
| **`critico`** | Planejamento (Fase 1), domínio complexo, migrations, auth/JWT, `agent_reviewer`, `agent_security` | `Gemini Neon (Medium)` | `Claude Opus` / `Sonnet Thinking` | Modelo principal / raciocínio alto |

*(Se o seu agente não trocar de modelo automaticamente em subagentes, mantenha o mesmo princípio: rode tasks simples em sessão rápida e abra uma sessão limpa no modelo mais forte para tasks `critico`, `agent_reviewer` e `agent_security`.)*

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

### Rodar os gates finais (Code Review → Segurança) e liberar o `git push`
```text
Rode as Fases 5 e 6 do vibe-loop: primeiro dispare o agent_reviewer somente leitura (loop Ping-Pong até zerar Blockers/Majors) e grave .git/vibe-review-approved.json; em seguida rode a agent_security nos 10 pilares OWASP e grave .git/vibe-security-approved.json para o HEAD atual.
```

---

## Como testar a trava dupla do `git push` em 10 segundos

Dentro de qualquer repositório Git com pelo menos 1 commit (sem os carimbos em `.git/`), rode:

```bash
node ~/.vibe-loop/security-push-gate.js --git-hook
```

Saída esperada (exit code `1`, bloqueando o push):
```text
BLOQUEADO PELO VIBE-LOOP-GUARD antes do git push:
- CODE REVIEW GATE: Nenhum carimbo encontrado para o commit a1b2c3d. Execute a skill agent_reviewer...
- SECURITY GATE: Nenhum carimbo encontrado para o commit a1b2c3d. Execute a skill agent_security...
```

Qualquer novo commit altera o hash do `HEAD` e invalida automaticamente ambos os carimbos até a nova rodada de revisão e segurança passar.

---

## Fechando o ciclo com CI/CD

Depois que o hook local libera o `git push`, a pipeline no servidor garante que nada quebre em ambiente limpo. Você pode usar o template genérico em [`examples/github-actions/ci-cd-template.yml`](./examples/github-actions/ci-cd-template.yml):

1. Copie `examples/github-actions/ci-cd-template.yml` para `.github/workflows/ci-cd.yml` no seu repositório.
2. Adapte os comandos de `lint`, `build` e `test` para a sua stack (`.NET`, `Node/TypeScript`, `Python`, `Java`, etc.).
3. Configure o segredo de deploy (ex.: `DEPLOY_HOOK_URL` ou credenciais da sua cloud) em **Settings → Secrets and variables → Actions** e proteja a branch `main` exigindo o status verde do job `ci-validate`.

---

## Licença

MIT — sinta-se livre para usar, adaptar para a sua stack e melhorar o fluxo.
