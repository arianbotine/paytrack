# Design

## Context

A aplicação web em `frontend/` usa React + Vite + MUI v5 + React Hook Form + Zod + TanStack Query. Os cards mobile de Contas a Pagar e Contas a Receber ([AccountsTable.tsx](../../../frontend/src/shared/components/AccountsTable.tsx), [MobileAccountCardActions.tsx](../../../frontend/src/shared/components/MobileAccountCardActions.tsx) e [MobileInstallmentCard.tsx](../../../frontend/src/shared/components/MobileInstallmentCard.tsx)) já estabelecem um bom padrão tátil (`minHeight: 44`, `tabular-nums`, menu overflow para ações secundárias/destrutivas). Porém, a casca de navegação, os diálogos `fullScreen`, o `CurrencyField`, o `PaymentHistoryDialog` e a tela `/payments` ainda operam com decisões desktop que degradam a usabilidade mobile. Ver `proposal.md` para motivação completa.

## Goals / Non-Goals

**Goals:**
- Estabelecer uma fundação mobile web coesa em `frontend/` (tokens válidos, `safe-area`, inputs `16px` no `xs`, padrão único de `Dialog` `fullScreen` com header/footer fixos e `BottomNavigation`).
- Corrigir bugs funcionais e ergonômicos nos fluxos de criar conta e registrar pagamento preservando a digitação em centavos no `CurrencyField` e a busca sob demanda no `Autocomplete` de Credor/Devedor.
- Paridade de qualidade mobile na tela `/payments` e no `PaymentHistoryDialog` seguindo a mesma linguagem visual dos cards mobile existentes.
- Organizar a implementação em 3 fases independentes e verificáveis para manter o escopo controlado e proteger a janela de contexto.

**Non-Goals:**
- Alterar contratos de API, endpoints do `backend/`/`bff-mobile/` ou schema Prisma.
- Alterar o aplicativo nativo em `mobile/` (Expo/React Native).
- Redesenhar a experiência desktop (`md+`), exceto melhorias estritamente compartilhadas que beneficiem ambos (como exibir erro do `CurrencyField` e eliminar duplicação no `PaymentHistoryDialog`).
- Trocar o comportamento de entrada do `CurrencyField` (continua em centavos) ou carregar toda a lista de Credores/Devedores antes de digitar.

## Decisions

### 1. Fundação de Tema, `safe-area` e Inputs Anti-Zoom iOS
- **Decisão:**
  - Adicionar `viewport-fit=cover` em `frontend/index.html`.
  - Definir `lighter` nas cores semânticas (`primary`, `success`, `error`, `warning`) via `alpha(..., 0.08)` no light e `alpha(..., 0.16)` no dark em `frontend/src/lib/theme.ts` (com augmentation de módulo do `PaletteColor`/`SimplePaletteColorOptions`), resolvendo silenciosamente os diversos usos existentes de `primary.lighter`, `success.lighter` e `error.lighter`.
  - Em `theme.ts`, aplicar em `MuiInputBase` / `MuiOutlinedInput` / `MuiSelect` o override `@media (max-width: 599.95px) { fontSize: '1rem' }` (16px) para evitar auto-zoom no iOS Safari sem inflar o layout desktop.
  - Em `MuiDialog`, zerar `borderRadius` automaticamente em `.MuiDialog-paperFullScreen`.
- **Alternativas consideradas:** Usar `maximum-scale=1` na meta viewport — rejeitado por prejudicar acessibilidade (bloqueia pinch-to-zoom para usuários com baixa visão).

### 2. Navegação Mobile com `BottomNavigation` + Drawer para Secundários
- **Decisão:** Em `MainLayout.tsx`, renderizar uma `Paper` + `BottomNavigation` fixa na base apenas em `xs`/`sm` (`display: { xs: 'block', md: 'none' }`), com `paddingBottom: 'env(safe-area-inset-bottom)'`, contendo 5 itens: `Dashboard`, `Pagar`, `Receber`, `Pagamentos` e `Mais` (aciona `toggleSidebar` para abrir o Drawer existente). No `AppBar` mobile, exibir o título da rota atual (mapeado a partir de `location.pathname`) e ajustar o `<Box component="main">` para `mt: { xs: '56px', sm: '64px' }` e `pb: { xs: 'calc(72px + env(safe-area-inset-bottom))', md: 3 }`.
- **Alternativas consideradas:** Manter apenas o menu hambúrguer — rejeitado porque os 4 fluxos principais representam a quase totalidade do uso operacional em celular e o canto superior esquerdo é a pior zona ergonômica para uso com uma mão.

### 3. Padrão Estrutural para Diálogos `fullScreen` com Formulário
- **Decisão:** Em `AccountFormDialog`, `QuickPaymentDialog`, `InstallmentEditDialog` e `EditPaymentDialog`, garantir que o `<form>` interno (quando presente) receba `style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}` (ou `component="form"` no `PaperProps` quando compatível) para que `DialogTitle` (com `IconButton` de fechar `X` >= 44px) e `DialogActions` (com `borderTop`, `pb: 'max(16px, env(safe-area-inset-bottom))'` e botões `minHeight: 44`) permaneçam fixos enquanto apenas `DialogContent` rola (`flex: 1, overflowY: 'auto'`).
- **Alternativas consideradas:** Criar um componente wrapper completamente novo e migrar todos os diálogos do app de uma vez — rejeitado para manter o escopo focado nos diálogos dos fluxos principais, podendo extrair um helper enxuto (`ResponsiveDialogTitle` ou estilos compartilhados) apenas onde reduzir repetição real.

### 4. Correção Controlada do `CurrencyField` (Digitação em Centavos)
- **Decisão:** Manter a lógica de interpretação por centavos (`digitsOnly / 100`), mas remover as atribuições imperativas `event.target.value = ...` em `handleFocus` e `handleBlur` (que entram em conflito com `value={displayValue}` controlado pelo React e quebram a posição do cursor em teclados Android/iOS). Em `AccountFormDialog`, passar `helperText={errors.amount?.message || currencyFieldHelperText}` para nunca suprimir erros de validação.
- **Alternativas consideradas:** Reescrever para máscara decimal livre — rejeitado por requisito explícito do produto (manter estilo app bancário).

### 5. Ergonomia Touch em `AccountFormDialog`, `InlinePaymentForm` e `QuickPaymentDialog`
- **Decisão:**
  - `AccountFormDialog`: manter `filterCounterpartiesAfterTyping`, adicionando `placeholder` explícito no `TextField` do `Autocomplete`. Substituir os botões icon-only dependentes de `Tooltip` no mobile por controles legíveis (ex.: chip/botão compacto rotulado `"Copiar último valor"` / `"Copiar tags"` / `"Total ↔ Parcela"` quando aplicável, ou `IconButton` >= 44px acompanhado de texto auxiliar visível). Remover `maxHeight: 340` da prévia de parcelas no mobile (`maxHeight: { xs: 'none', md: 340 }`) para eliminar scroll preso.
  - `InlinePaymentForm`: quando `installmentPreview.length === 1` e o usuário expandir o `Accordion`, selecionar automaticamente `[1]` via `setValue`/callback para evitar o estado de botão `Criar` silenciosamente desabilitado; ajustar padding no `xs` (`p: { xs: 1.5, sm: 3 }`).
  - `QuickPaymentDialog`: executar `amountRef.current?.focus()` apenas quando `!fullScreen` (desktop). Compactar o card superior removendo a duplicação de `entityName` e usando grid `xs={6}` para Vencimento / Total / Pendente. Trocar `ErrorOutline` + `Tooltip` por `FormHelperText` inline quando `autoFilledMethod` for verdadeiro. Adicionar chips rápidos para os métodos mais comuns (`PIX`, `Cartão de Crédito`, `Cartão de Débito`, `Dinheiro`) sincronizados com o `Select` completo para os demais métodos.

### 6. `MobilePaymentCard` e Consolidação do `PaymentHistoryDialog`
- **Decisão:**
  - Em `PaymentsTable.tsx`, usar `useMediaQuery(theme.breakpoints.down('md'))` para renderizar `MobilePaymentCard` no mobile (espelhando `MobileInstallmentCard`: cabeçalho com entidade + chip de tipo, valor destacado com `tabular-nums`, data exata + relativa, método, parcela(s) com expansão para múltiplas alocações, referência e observações inline, e `IconButton` `MoreVert` de `44x44px` para Editar/Excluir). Em `PaymentFilters.tsx`, ajustar `ToggleButtonGroup` para layout compacto em `xs` (ocultando ícones ou usando rótulos curtos sem estourar `360px`). Em `EditPaymentDialog.tsx`, ativar `fullScreen={fullScreen}` no mobile com header/footer fixos.
  - Em `PaymentHistoryDialog.tsx` e `PaymentHistoryTimeline.tsx`, remover o card de resumo duplicado do dialog e o `Accordion` colapsável redundante quando renderizado dentro do dialog (mantendo prop opcional caso usado fora). Usar grid responsivo (`xs={4}` com tipografia compacta ou 2 linhas) para Total/Pago/Pendente sem overflow em `360px`, reduzir paddings em `xs`, exibir `formatLocalDatetime` junto à data relativa e renderizar `item.reference` quando presente, além de substituir `borderLeft: '4px solid'` / `warning.50` por superfície neutra/semântica limpa com `warning.lighter`. Conectar `onAddPayment` em `PayablesPage` e `ReceivablesPage` quando a conta tiver parcela em aberto.

### 7. Validação E2E Mobile Web com o Playwright Existente (`frontend/e2e`)
- **Decisão:** Adicionar cenários E2E automatizados no projeto Playwright `mocked` já configurado em `frontend/playwright.config.ts` (`frontend/e2e/specs/mocked/`, executado via `cd frontend && npm run test:e2e:mocked`), reutilizando `seedMockAuthSession`, `registerMocks` e `fulfillJson` de `frontend/e2e/fixtures/mocked.ts` e seguindo a convenção de seletores semânticos (`getByRole`, `getByLabel`, `getByText`) documentada em `frontend/e2e/README.md`.
- **Viewports e escopo:** Configurar o bloco de testes mobile com `test.use({ viewport: { width: 390, height: 844 } })` e incluir verificações explícitas em `360x800` para garantir ausência de overflow horizontal (`document.documentElement.scrollWidth <= window.innerWidth`), alvos táteis `>= 44px` (`boundingBox()`), `font-size >= 16px` em inputs (`getComputedStyle`) e comportamento dos diálogos `fullScreen`, `CurrencyField`, `InlinePaymentForm`, `QuickPaymentDialog`, `MobilePaymentCard`, `PaymentFilters` e `PaymentHistoryDialog`.
- **Alternativas consideradas:** Criar um novo projeto Playwright mobile separado em `playwright.config.ts` ou exigir `full-stack` com Docker/Testcontainers — rejeitado porque `mocked` já roda rapidamente sem Docker, permite cenários determinísticos (incluindo múltiplas alocações, `reference`, `notes` e último método autopreenchido) e mantém o comando `npm run test:e2e:mocked` como porta única de validação rápida.

## Risks / Trade-offs

- **Altura de teclado virtual em dialogs `fullScreen`:** Em alguns navegadores Android/iOS, `100vh` inclui a área atrás da barra do navegador. → **Mitigação:** Usar `100dvh` com fallback `100vh` na altura do container do formulário dentro do `Dialog fullScreen` para manter o rodapé visível com o teclado aberto.
- **Testes E2E existentes em `frontend/`:** Mudanças de rótulo ou estrutura em `MainLayout`, `PaymentsTable` ou diálogos podem impactar seletores Playwright em viewport desktop ou mobile. → **Mitigação:** Preservar `aria-label`, textos de botões principais e estrutura desktop (`md+`) intactos; validar com `npm run build` e `npm run lint:check` ao final de cada fase.
- **Aumento de escopo em uma única sessão de implementação:** 14 arquivos no frontend podem gerar muito contexto se alterados todos de uma vez. → **Mitigação:** Estruturar `tasks.md` em 3 fases autocontidas e independentes (Fase 1: Fundação & Casca -> Fase 2: Criar Contas & Pagamento -> Fase 3: Histórico & `/payments`), cada uma com validação própria.
