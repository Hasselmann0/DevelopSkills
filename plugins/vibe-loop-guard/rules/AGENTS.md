# Regras Globais do Sistema Vibe-Loop

Estas diretrizes aplicam-se a projetos de desenvolvimento de software no workspace (não alteram perguntas conceituais soltas no chat):

## 1. Política Visual via Paper.design MCP (Economia de Tokens)
Sempre que houver criação ou alteração visual/estética de telas, layouts ou componentes de UI (quando o MCP visual estiver ativo):
- **Não itere visual direto no código.** Faça primeiro a exploração visual no canvas do **Paper.design via MCP** usando um subagente leve (`flash`), atuando apenas no artboard/seleção alvo (nunca leia o documento inteiro).
- **Criação Nova (algo que ainda não existe):** gere obrigatoriamente **3 opções distintas e coerentes** dentro do escopo visual / Design Tokens do projeto (`Opção 1`, `Opção 2`, `Opção 3`) e pause aguardando a escolha do usuário.
- **Alteração em Algo Existente:** monte obrigatoriamente um comparativo **Antes vs. Depois lado a lado** (`Atual (Antes)` | `Proposta A` | `Proposta B` | `Proposta C`) e pause aguardando a escolha do usuário.
- **Sincronização Única:** somente após a aprovação visual no canvas, aplique o resultado **uma única vez** no código (priorizando Design Tokens como `tokens.css` / `theme.ts`).

## 2. Gate Obrigatório de Segurança Pré-Push
- Antes de executar qualquer `git push` (especialmente para `main`/`master` ou produção), é obrigatório rodar a auditoria da skill `agent_security` (em subagente/contexto isolado no modelo principal / Tier `critico`) sobre o `git diff` completo.
- Vulnerabilidades **CRÍTICAS** e **ALTAS** devem ser corrigidas antes do push.
- Após aprovação (0 Críticas e 0 Altas) e com os commits finalizados, grave `.git/vibe-security-approved.json` com o hash exato de `git rev-parse HEAD` (`commit`, `approvedAt`, `critical: 0`, `high: 0`, `summary`). Um hook determinístico (`PreToolUse` / `pre-push`) bloqueará qualquer `git push` sem esse carimbo válido para o commit atual.
- **Nunca** fabrique ou grave `.git/vibe-security-approved.json` sem ter efetivamente executado a auditoria `agent_security` no código atual.
