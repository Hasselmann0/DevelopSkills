# Regras Globais do Sistema Vibe-Loop

Estas diretrizes aplicam-se a projetos de desenvolvimento de software no workspace (não alteram perguntas conceituais soltas no chat):

## 1. Política Visual via Paper.design MCP (Economia de Tokens)
Sempre que houver criação ou alteração visual/estética de telas, layouts ou componentes de UI (quando o MCP visual estiver ativo):
- **Não itere visual direto no código.** Faça primeiro a exploração visual no canvas do **Paper.design via MCP** usando um subagente leve (`simples` / `Gemini Helium (Medium)`), atuando apenas no artboard/seleção alvo (nunca leia o documento inteiro).
- **Criação Nova (algo que ainda não existe):** gere obrigatoriamente **3 opções distintas e coerentes** dentro do escopo visual / Design Tokens do projeto (`Opção 1`, `Opção 2`, `Opção 3`) e pause aguardando a escolha do usuário.
- **Alteração em Algo Existente:** monte obrigatoriamente um comparativo **Antes vs. Depois lado a lado** (`Atual (Antes)` | `Proposta A` | `Proposta B` | `Proposta C`) e pause aguardando a escolha do usuário.
- **Sincronização Única:** somente após a aprovação visual no canvas, aplique o resultado **uma única vez** no código (priorizando Design Tokens como `tokens.css` / `theme.ts`).

## 2. Gates Obrigatórios Pré-Push (Code Review → Segurança)
Antes de executar qualquer `git push` (especialmente para `main`/`master` ou produção), são obrigatórios **dois gates em sequência**, ambos rodando preferencialmente em **subagente isolado no Tier `critico` (`Gemini Neon (Medium)`)** sobre o `git diff` completo:

### 2.1. Gate de Code Review (`agent_reviewer` — roda PRIMEIRO em Loop Ping-Pong)
- Audite o `git diff` completo com a skill `agent_reviewer` em **subagente somente leitura** (Clean Code, SOLID, desacoplamento, aderência arquitetural, pragmatismo DRY/KISS/YAGNI, performance óbvia e qualidade de testes).
- Quando houver achados **BLOCKER** ou **MAJOR**, o Reviewer devolve tarefas estruturadas (`FIX-REV-XX`) para um subagente Desenvolvedor corrigir e validar build/testes, retornando para nova rodada de revisão (**máximo de 3 rodadas** antes de escalar ao usuário).
- Após aprovação (`blockers: 0` e `majors: 0`) e com os commits finalizados, grave `.git/vibe-review-approved.json` com o hash exato de `git rev-parse HEAD` (`commit`, `approvedAt`, `blockers: 0`, `majors: 0`, `summary`).

### 2.2. Gate de Segurança (`agent_security` — roda DEPOIS do Code Review)
- Audite o `git diff` já refatorado com a skill `agent_security` (10 pilares OWASP/CWE).
- Vulnerabilidades **CRÍTICAS** e **ALTAS** devem ser corrigidas antes do push (se houver novo commit de correção, revalide o diff da correção no `agent_reviewer` e atualize ambos os carimbos para o novo `HEAD`).
- Após aprovação (`critical: 0` e `high: 0`) e com os commits finalizados, grave `.git/vibe-security-approved.json` com o hash exato de `git rev-parse HEAD` (`commit`, `approvedAt`, `critical: 0`, `high: 0`, `summary`).

### Trava Determinística
- Um hook determinístico (`PreToolUse` / `pre-push`) bloqueará qualquer `git push` sem **ambos os carimbos válidos para o commit `HEAD` atual** (`.git/vibe-review-approved.json` e `.git/vibe-security-approved.json`).
- **Nunca** fabrique ou grave `.git/vibe-review-approved.json` ou `.git/vibe-security-approved.json` sem ter efetivamente executado as respectivas auditorias (`agent_reviewer` e `agent_security`) no código atual.
