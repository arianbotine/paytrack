# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Usuários primários:** Gestores financeiros e contadores de pequenas e médias empresas (PMEs) que acompanham contas a pagar, contas a receber, parcelas, vencimentos e baixas no dia a dia.
- **Papéis de operação no sistema:** `OWNER`, `ADMIN`, `ACCOUNTANT` e `VIEWER` dentro de cada organização, além de `SystemAdmin` responsável pelo painel administrativo global (`/admin`).

## Product Purpose

O PayTrack é um sistema financeiro multi-tenant para gestão de contas a pagar e contas a receber. Existe para dar controle confiável sobre compromissos financeiros, parcelas, baixas com alocação e vencimentos, permitindo que equipes financeiras e contadores acompanhem o que vence, registrem pagamentos/recebimentos com precisão e consultem relatórios operacionais sem depender de planilhas fragmentadas.

Sucesso para o produto significa previsibilidade de vencimentos, rastreabilidade de cada baixa/alocação e operação cotidiana rápida e segura entre diferentes organizações.

## Positioning

Controle rigoroso de parcelas, baixas com alocação e isolamento multi-tenant sem o peso e a complexidade de um ERP completo.

## Operating Context

- **Superfície principal (web):** Aplicação React + Vite (`frontend/`) onde ocorre a operação completa — dashboard, contas a pagar, contas a receber, baixas/pagamentos, importação em lote, relatórios (pagamentos, itens de parcelas, contas pendentes, ranking de contas), cadastros (fornecedores, clientes/devedores, categorias, tags, usuários), configurações da organização e administração global.
- **Superfície secundária (mobile):** Aplicativo Expo / React Native (`mobile/`, via `bff-mobile/`) tratado como superfície secundária ou separada, voltado a acompanhamento rápido e operações essenciais.
- **Rotinas e fluxo de trabalho:** Autenticação via e-mail/senha (JWT) ou login social com Google, seleção e troca de organização ativa (com limpeza de cache para evitar vazamento entre tenants), conferência de alertas de vencimento, lançamento e baixa de parcelas e análise em relatórios.

## Capabilities and Constraints

- **Isolamento multi-tenant obrigatório:** Toda operação de domínio é isolada por `organizationId`; a troca de organização limpa o estado em cache no cliente.
- **Controle de acesso (RBAC):** Permissões diferenciadas por papel (`OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`) e área administrativa separada para `SystemAdmin`.
- **Contratos financeiros e de data:** Moeda em Real brasileiro (`BRL`), valores persistidos com precisão `Decimal(15,2)`, datas armazenadas e trafegadas em UTC/ISO no backend com conversão para o fuso local na exibição e entrada do frontend.
- **Idioma voltado ao usuário:** Português do Brasil (`pt-BR`) em toda a interface, mensagens de erro e relatórios.
- **Terminologia de domínio:** Organizações, Contas a Pagar (`payables`), Contas a Receber (`receivables`), Parcelas (`installments`), Pagamentos/Baixas com Alocações (`payments` / `allocations`), Fornecedores (`vendors`), Clientes/Devedores (`customers`), Categorias, Tags e Importação em Lote (`batch-import`).

## Brand Commitments

- **Nome:** PayTrack.
- **Idioma e tom:** Português do Brasil, claro e objetivo, adequado ao contexto financeiro/contábil.
- **Ativos existentes:** Favicon web em `frontend/favicon.png` e ícones/splash mobile em `mobile/assets/`. Sem outras restrições adicionais de marca ou voz registradas até o momento.

## Evidence on Hand

- **Código e fluxos reais:** Aplicação web funcional em `frontend/src/features/` com suíte E2E Playwright (`frontend/e2e/`), API NestJS + Prisma em `backend/`, BFF em `bff-mobile/` e app móvel em `mobile/`.
- **Dados de demonstração:** Seeds locais em `backend/prisma/` (exclusivamente para ambiente local, não representam clientes reais).
- **Ausências que não devem ser fabricadas:** Não há depoimentos de clientes, estudos de caso, métricas públicas de adoção, menções de imprensa ou tabelas de preços comerciais no repositório.

## Product Principles

1. **Precisão financeira acima de tudo:** Parcelas, saldos, alocações e datas de vencimento devem ser inequívocos e coerentes com o contrato `Decimal(15,2)` e UTC/local.
2. **Isolamento visível e seguro entre organizações:** O usuário deve sempre saber em qual organização está operando, sem risco de confusão ou mistura de dados entre tenants.
3. **Agilidade operacional sem peso de ERP:** Priorizar fluxos diretos para conferir vencimentos, lançar contas, dar baixas e importar em lote, reduzindo atrito no uso diário.
4. **Rastreabilidade nas baixas e relatórios:** Cada pagamento, parcela pendente e alteração relevante deve ser fácil de localizar, auditar e explicar para gestores e contadores.

## Accessibility & Inclusion

Seguir boas práticas de acessibilidade **WCAG 2.1 AA** (contraste adequado, navegação por teclado, rótulos semânticos e estados claros para alertas e formulários financeiros). Sem requisitos regulatórios adicionais definidos além desse padrão.
