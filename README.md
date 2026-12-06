# AI Engineering Skills — Planejamento Controlado & Segurança

Coleção de skills para estruturar o desenvolvimento de software assistido por IA com **controle arquitetural**, **entregas incrementais** e **revisão de segurança**, evitando código "caixa-preta".

---

## Skills incluídas

| Skill | Arquivo | O que faz |
| :--- | :--- | :--- |
| **`Agente_RoadMap`** | [`Agente_RoadMap/SKILL.md`](./Agente_RoadMap/SKILL.md) | Analisa requisitos brutos, alinha dúvidas técnicas antes de codar, gera a especificação (`REQUISITOS_MVP.md`) e quebra o projeto em tarefas atômicas (`ROADMAP.md`) na ordem de compilação, com explicações didáticas nível júnior. |
| **`agent_security`** | [`agent_security/SKILL.md`](./agent_security/SKILL.md) | Audita back-end e front-end em 10 pilares críticos (OWASP Top 10, BOLA/IDOR, race conditions, vazamento de tokens, rate limiting e headers de segurança) antes do deploy. |

---

## Como o fluxo funciona

1. **Requisitos e Diagnóstico:** envie seus requisitos (`.txt` ou `.md`) e acione a skill `Agente_RoadMap`. Ela aponta ambiguidades e faz perguntas diretas antes de escrever qualquer código.
2. **Especificação e Roadmap:** após suas respostas, a skill gera o `REQUISITOS_MVP.md` e o `ROADMAP.md` dividido em `TASK-01`, `TASK-02`, ..., cada uma compilável e testável isoladamente.
3. **Execução em lotes pequenos:** peça ao agente para executar de **1 a 3 tasks por vez**, revise o código e valide o build antes de avançar.
4. **Revisão de Segurança:** ao fechar o MVP, rode a skill `agent_security` para encontrar e corrigir brechas antes de subir para produção.

---

## Como usar

Você pode copiar as pastas `Agente_RoadMap/` e `agent_security/` para o diretório de skills do seu agente (Antigravity, Claude Code, Cursor, Codex, etc.) ou referenciar o arquivo `SKILL.md` diretamente no contexto da conversa.

### Exemplo de prompt para execução controlada

```text
Implemente apenas da TASK-01 até a TASK-03 do @ROADMAP.md seguindo estritamente a arquitetura definida, rode a validação e aguarde minha revisão antes de continuar.
```

---

## Por que manter explicações didáticas nas tasks?

- **Menos alucinação:** explicitar o *porquê* e as armadilhas comuns reduz improvisos do modelo.
- **Code review real:** você entende e valida cada decisão em vez de aceitar código gerado às cegas.
- **Estudo prático:** ideal para projetos pessoais e para quem está aprendendo arquitetura e boas práticas na prática.
