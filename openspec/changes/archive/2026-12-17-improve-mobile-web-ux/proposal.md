# Proposal

## Why

Ao acessar a aplicação web do PayTrack por navegadores mobile, a experiência sofre quebras estruturais nos fluxos mais frequentes — criar contas, registrar pagamentos e consultar históricos — porque diálogos `fullScreen`, campos monetários, tooltips hover-only, a tela de `/payments` e a navegação principal ainda seguem padrões desktop apenas esticados para telas estreitas. Como os cards mobile de Contas a Pagar e a Receber já possuem uma base ergonômica sólida, fechar essa lacuna agora elimina bloqueios críticos de usabilidade no toque e torna a operação financeira fluida em dispositivos móveis.

## What Changes

- **Fundação e casca mobile web (`MainLayout`, `theme.ts`, `index.html`)**:
  - Adicionar `viewport-fit=cover` e suporte a `env(safe-area-inset-*)`.
  - Definir tokens faltantes (`primary.lighter`, `success.lighter`, `error.lighter`, `warning.lighter`) no tema e garantir `font-size: 16px` em inputs no breakpoint mobile (`xs`) para prevenir zoom automático no iOS Safari.
  - Exibir título contextual da rota no `AppBar` mobile, corrigir o espaçamento superior (`mt: 56px` em `xs`) e adicionar `BottomNavigation` fixa no mobile para os destinos principais (`Dashboard`, `Pagar`, `Receber`, `Pagamentos` e `Mais` abrindo o Drawer).
  - Estabelecer padrão consistente de `Dialog` em modo `fullScreen` (sem `borderRadius`, cabeçalho fixo com botão de fechar `X`, conteúdo rolável independente e rodapé de ações fixo respeitando `safe-area`).
- **Fluxos mobile de criação de contas e registro de pagamentos**:
  - Corrigir bugs do `CurrencyField` preservando a digitação em centavos (estilo app bancário), removendo mutações imperativas de `event.target.value` em `onFocus`/`onBlur` e garantindo exibição de `errors.amount?.message` em `AccountFormDialog`.
  - Refatorar `AccountFormDialog` e `InlinePaymentForm` para layout `fullScreen` com header/footer fixos, placeholder explícito no `Autocomplete` de Credor/Devedor (mantendo a busca após digitação), ações secundárias legíveis em toque (sem depender de hover/Tooltip), remoção do scroll preso interno na prévia de parcelas e auto-seleção automática da parcela única ao expandir pagamento imediato.
  - Refatorar `QuickPaymentDialog` para remover `autoFocus` no mobile, compactar o card de resumo sem duplicar o nome da entidade, substituir o ícone `ErrorOutline` + Tooltip por texto auxiliar inline no método autopreenchido e oferecer atalhos rápidos de seleção de método de pagamento.
- **Histórico de contas e listagem global de pagamentos**:
  - Implementar visão em cards mobile (`MobilePaymentCard`) em `PaymentsTable` (`/payments`) com data exata, referência e observações visíveis inline e ações em menu overflow com alvo tátil mínimo de 44px, além de tornar `EditPaymentDialog` `fullScreen` no mobile.
  - Redesenhar `PaymentHistoryDialog` e `PaymentHistoryTimeline` para eliminar o resumo financeiro duplicado e o `Accordion` redundante, corrigir overflow horizontal em telas de 360px, reduzir paddings aninhados, exibir data exata e referência inline, remover o estilo `borderLeft: '4px solid'` / `warning.50` e conectar a ação de registrar pagamento direto a partir do histórico quando houver saldo pendente.
- **Validação E2E mobile web com Playwright (`frontend/e2e`)**:
  - Adicionar cenários automatizados no projeto Playwright `mocked` existente (`frontend/e2e/specs/mocked/`), executados em viewports mobile (`390x844` e `360x800`), validando navegação inferior, inputs anti-zoom, fluxos de criação de conta e pagamento rápido, cards mobile de `/payments`, filtros em `360px` e histórico por conta sem regressões.

## Capabilities

### New Capabilities

- `mobile-web-shell`: Navegação mobile web com barra inferior (`BottomNavigation`), cabeçalho contextual, suporte a áreas seguras (`safe-area`), inputs anti-zoom no iOS, tokens de destaque consistentes e padrão de diálogos `fullScreen` com cabeçalho e rodapé fixos.
- `mobile-account-payment-flows`: Experiência mobile web para criação/edição de contas (`AccountFormDialog`, `CurrencyField`, `InlinePaymentForm`) e registro rápido de pagamentos/recebimentos (`QuickPaymentDialog`).
- `mobile-payment-history`: Visualização e operação mobile web do histórico global de pagamentos (`/payments`, `PaymentsTable`, `EditPaymentDialog`) e do histórico por conta (`PaymentHistoryDialog`, `PaymentHistoryTimeline`).

### Modified Capabilities

<!-- Nenhum requisito das specs existentes em openspec/specs/ sofre alteração de contrato. -->

## Impact

- **Código afetado:** Exclusivamente `frontend/` (`index.html`, `src/lib/theme.ts`, `src/shared/components/Layout/MainLayout.tsx`, `src/shared/components/CurrencyField.tsx`, `src/shared/components/AccountFormDialog.tsx`, `src/shared/components/InlinePaymentForm.tsx`, `src/shared/components/PaymentHistoryDialog.tsx`, `src/shared/components/PaymentHistoryTimeline.tsx`, `src/features/payments/components/QuickPaymentDialog.tsx`, `src/features/payments/components/PaymentsTable.tsx`, `src/features/payments/components/MobilePaymentCard.tsx`, `src/features/payments/components/EditPaymentDialog.tsx`, `src/features/payments/components/PaymentFilters.tsx`, `src/features/payables/pages/PayablesPage.tsx`, `src/features/receivables/pages/ReceivablesPage.tsx`, além de specs/mocks em `e2e/specs/mocked/` e `e2e/fixtures/mocks/`).
- **APIs e banco de dados:** Nenhum impacto no `backend/`, `bff-mobile/` ou schema Prisma.
- **Dependências:** Nenhuma nova dependência externa necessária (uso de componentes já presentes em `@mui/material` e da suíte Playwright já configurada em `frontend/playwright.config.ts`).
- **Qualidade e validação:** Build de TypeScript/Vite (`cd frontend && npm run build`), checagem de lint sem autofix (`cd frontend && npm run lint:check`) e suíte E2E Playwright (`cd frontend && npm run test:e2e:mocked`) cobrindo os fluxos em viewport mobile (`360–390px`).
