---
trigger: model_decision
description: "Aplicar em toda solicitação que envolva experiência de usuário (UX/UI) no frontend ou mobile — seja solicitação direta ou via OpenSpec (explore, propose, apply) — para acionar proativamente a skill impeccable."
---

# Experiência de Usuário (UX/UI) com `impeccable`

## Regra geral

Em **toda** solicitação que envolver experiência de usuário (UX/UI) — seja em um pedido direto ou em fluxos do **OpenSpec** (`openspec-explore`, `openspec-propose`, `openspec-apply-change`, `openspec-sync-specs`, etc.) — utilize proativamente a skill [impeccable](../skills/impeccable/SKILL.md), mesmo que o usuário não a mencione explicitamente.

## Quando aplicar

- Criação, redesign, refinamento, revisão, auditoria, polimento, simplificação ou documentação de interfaces em `frontend/` (React + Vite) e `mobile/` (Expo / React Native).
- Ajustes de fluxos de uso, hierarquia visual, layout, espaçamento, tipografia, cor, movimento, microcopy/textos em português, mensagens de erro, acessibilidade, responsividade, estados vazios, onboarding e casos de borda.
- Mudanças no OpenSpec cuja proposta, especificação, design ou lista de tarefas impactem telas, componentes, navegação, feedback visual ou qualquer interação com o usuário.

## Como aplicar

- Leia `.agents/skills/impeccable/SKILL.md` antes de planejar ou editar a interface.
- Siga o fluxo de setup da skill:
  - Execute `<skill-base-dir>/scripts/impeccable context` uma vez por sessão (com `--target <caminho>` quando houver arquivo ou rota alvo).
  - Carregue o playbook adequado ao pedido (comando específico ou `reference/new-work.md` para superfícies novas/redesign; `reference/shape.md` ao planejar UX/UI antes de implementar).
  - Leia `reference/craft-floor.md` imediatamente antes de qualquer edição de UI (pode ser ignorado em etapas apenas de planejamento).
- Em demandas do **OpenSpec**:
  - Durante exploração/proposta (`openspec-explore` / `openspec-propose`), use os princípios e playbooks de planejamento da skill (`shape`, `critique`, `audit`, etc.) para qualificar a proposta, specs e design de UX.
  - Durante implementação (`openspec-apply-change`), siga a skill antes de editar componentes ou telas.
- No `mobile/`, combine o uso de `impeccable` com as skills específicas de criação de telas/features/componentes em `.github/skills/` quando aplicável.

## Quando não aplicar

- Tarefas exclusivamente de backend, BFF, banco de dados, migrações, scripts, infraestrutura ou documentação técnica sem impacto em UX/UI.
