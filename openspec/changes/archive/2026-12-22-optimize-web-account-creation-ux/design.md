# Design

## Context

Veja [proposal.md](proposal.md) para a motivação e o escopo funcional.
Atualmente, a criação e edição web de Contas a Pagar e Contas a Receber compartilham um único componente monolítico ([AccountFormDialog.tsx](../../../../frontend/src/shared/components/AccountFormDialog.tsx), ~1.554 linhas) que consome [CurrencyField.tsx](../../../../frontend/src/shared/components/CurrencyField.tsx), [InlinePaymentForm.tsx](../../../../frontend/src/shared/components/InlinePaymentForm.tsx) e [accountSchemas.ts](../../../../frontend/src/shared/schemas/accountSchemas.ts). As páginas [PayablesPage.tsx](../../../../frontend/src/features/payables/pages/PayablesPage.tsx) e [ReceivablesPage.tsx](../../../../frontend/src/features/receivables/pages/ReceivablesPage.tsx) delegam o envio para `useAccountOperations` (via `usePayableOperations` e `useReceivableOperations`), cujo callback `onCreateSuccess` atualmente sempre fecha o modal.

O nome da organização ativa já está disponível no cliente via `useAuthStore` (`user?.currentOrganization?.name`), usado em `OrganizationSwitcher.tsx`. Nenhuma alteração de API backend ou schema Prisma é necessária: o contrato de criação (`POST /payables` e `POST /receivables`) já aceita `payment.paymentDate` em formato ISO/UTC e todos os demais campos permanecem inalterados.

## Goals / Non-Goals

**Goals:**
- Estruturar `AccountFormDialog` em 3 zonas com hierarquia visual clara e fluxo linear de teclado (`autoFocus` → `Fornecedor/Cliente *` → `Valor *` → `Data de Vencimento *`).
- Suportar cadência diária rápida via `"Criar e nova"`, `Ctrl/Cmd+Enter`, chips rápidos de parcelas, sugestões não intrusivas de histórico e baixa inline simplificada.
- Corrigir todos os defeitos de estado, validação e acessibilidade levantados na auditoria UX (`F1`, `F3`–`F9`, `F13`–`F17`, `F19`–`F21`).
- Decompor sub-blocos coesos para manter `AccountFormDialog` legível e fácil de testar.

**Non-Goals:**
- Alterar o app mobile (`mobile/src/shared/components/CreateAccountSheet.tsx`) ou `bff-mobile/` nesta change.
- Alterar endpoints ou DTOs do backend (`backend/`).
- Substituir a digitação ATM de `CurrencyField` por digitação decimal livre (a experiência ATM foi explicitamente confirmada para ser mantida).

## Decisions

### 1. Estrutura compacta, classificação entre contraparte e valor, validação discreta e rodapé fixo
- **Decisão:** Em vez de caixas aninhadas com cabeçalhos `"Dados Obrigatórios"` / `"(Opcional)"`, estruturar o `DialogContent` por proximidade e ritmo limpo (`size="small"` consistente):
  1. **Identificação e Classificação:** `Fornecedor`/`Cliente` (linha inteira com foco automático ao abrir) seguido imediatamente por `Categoria` e `Tags` lado a lado. Essa ordem acompanha a causalidade real do preenchimento: escolher a contraparte sugere `Categoria` logo abaixo e destrava os chips de último valor/tags sem saltos visuais.
  2. **Valores, Vencimento e Parcelamento:** separados por um `Divider` sutil, `Valor` e `Data de Vencimento` lado a lado, seguidos pela barra compacta de parcelamento (`À vista`, `2x`, `3x`, `6x`, `12x`, `Outro`) com resumo em 1 linha + `Collapse` `"Ver cronograma das N parcelas"`.
  3. **Complementos recolhidos:** `Observações` atrás de `"+ Adicionar observação"` quando vazia (auto-expandida se `account?.notes` ou `initialDuplicateData?.notes` tiver texto) e `InlinePaymentForm` como card discreto com `Switch` explícito sem badge `"Opcional"`.
- **Sem rótulos "Obrigatório"/"Opcional":** remover textos `"Obrigatório"`, `"Opcional"`, `"(opcional)"` e asteriscos visuais nos rótulos; quando o usuário tentar enviar com algum campo faltando, React Hook Form destaca os campos pendentes inline e move o foco automaticamente para o primeiro campo com erro.
- **Ergonomia de viewport (ações sempre visíveis):** no desktop, o `Dialog` usa `PaperProps.sx={{ maxHeight: '90dvh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}` e `<form>` em coluna flex (`minHeight: 0`), mantendo `DialogTitle` fixo no topo, `DialogContent` com rolagem interna (`flex: 1, overflowY: 'auto'`) e `AccountFormSummaryBar` + `DialogActions` sempre fixos na base.
- **Ordem de `Tab`:** linear acompanhando a ordem visual (`Fornecedor/Cliente` → `Categoria` → `Tags` → `Valor` → `Data de Vencimento`), com botões auxiliares `+` e alternância Total/Parcela usando `tabIndex={-1}` para não interromper a digitação rápida.

### 2. `CurrencyField` ATM preservado + fonte única de verdade + colagem segura
- **Decisão:**
  - Manter o comportamento `onChange` estilo ATM (dígitos divididos por 100) e adicionar `placeholder="0,00"` + `fontVariantNumeric: 'tabular-nums'`.
  - Adicionar handler `onPaste` que detecta strings com separador decimal explícito (`,` ou `.`, ex.: `1.500,50`, `1500,5`, `1500.50`): quando detectado, converte o valor monetário exato e chama `onChange(roundedValue)` com `event.preventDefault()`. Textos sem separador decimal continuam passando pelo fluxo padrão.
  - Em `AccountFormDialog`, corrigir o `useEffect` de sincronização de `userInputValue` → `amount`: quando `userInputValue === null`, chamar `setValue('amount', 0, { shouldDirty: true, shouldValidate: true })` (e sempre passar `{ shouldDirty: true }` nas atualizações iniciadas pelo usuário). Ao desmarcar parcelamento (`installmentCount === 1`), resetar `userInputMode` para `'total'`.
- **Alternativa considerada:** Migrar para digitação decimal livre (sem centavos automáticos). Rejeitada por preferência explícita dos usuários pelo fluxo ATM.

### 3. Sugestões facilitadoras de histórico (não intrusivas)
- **Decisão:**
  - Substituir o flash de borda verde de 1,8s por uma indicação textual persistente enquanto a categoria estiver com o valor sugerido (`"Sugerida da última conta"` dentro de um elemento `aria-live="polite"`), que some assim que o usuário altera ou limpa a categoria.
  - Substituir os ícones `ContentCopy` desabilitados por chips discretos e clicáveis exibidos **somente quando houver dado aplicável** em `latestCategoryAccount` (ex.: `Usar último: R$ 482,10` abaixo de `Valor *` e `Usar últimas tags: Fixo, Luz` abaixo de `Tags`). Quando aplicados, exibem estado curto de confirmação (`Aplicado`).
  - Proteger o `useEffect` de reset de categoria quando `initialDuplicateData` estiver presente (`categoryManuallyChanged` inicializado como `Boolean(initialDuplicateData?.categoryId)`), evitando sobrescrever a categoria duplicada.
- **Alternativa considerada:** Preencher automaticamente valor e tags sem clique. Rejeitada porque valor varia com frequência e auto-preencher silenciosamente aumenta risco de erro financeiro; o chip de 1 clique funciona como facilitador opcional.

### 4. Fluxo `"Criar e nova"` sem quebrar a arquitetura de mutações
- **Decisão:**
  - Estender a assinatura de `onSubmit` entre `AccountFormDialog` → `PayableFormDialog`/`ReceivableFormDialog` → `PayablesPage`/`ReceivablesPage` com uma opção `{ keepOpen?: boolean }` (ou `onSubmitSuccess` controlado via ref/callback nas páginas).
  - Quando `keepOpen` for `true`, o callback `onCreateSuccess` de `usePayableOperations`/`useReceivableOperations` não fecha o diálogo; em vez disso, sinaliza sucesso ao `AccountFormDialog` (via prop `resetSignal` ou retorno `Promise<void>`), que limpa todos os campos para `getDefaultAccountValues()`, reseta estados locais (`isInstallment`, `userInputValue`, `userInputMode`, `notesExpanded`, `paymentExpanded`) e devolve o foco ao campo `Fornecedor/Cliente *`.
  - O toast global de sucesso já disparado por `useAccountOperations` confirma imediatamente que a conta foi gravada.
- **Alternativa considerada:** Duplicar a mutação dentro de `AccountFormDialog`. Rejeitada para preservar a separação atual de responsabilidades nas páginas e nos hooks `usePayables`/`useReceivables`.

### 5. `InlinePaymentForm` simplificado e sem bloqueio silencioso
- **Decisão:**
  - Renderizar `InlinePaymentForm` sempre em modo criação (mesmo com `amount <= 0`).
  - Substituir `Accordion` como proxy de estado por um card com `Switch` explícito (`"Já foi pago agora?"` / `"Já foi recebido agora?"`). Quando desligado, `payment` não é enviado e não bloqueia submit. Quando ligado com `amount <= 0`, exibe aviso inline suave (`"Informe o valor acima para selecionar as parcelas"`). Quando ligado com `amount > 0`, pré-seleciona automaticamente a parcela `1` (ou única) e exibe botão `"Selecionar todas"` / `"Desmarcar todas"` quando houver `>1` parcela.
  - Trocar `paymentDate` de `type="datetime-local"` para `type="date"` com padrão `getTodayLocalInput()`. Na serialização do submit, converter `YYYY-MM-DD` para ISO local/UTC compatível com o contrato existente (mantendo validação de que a data não pode ser futura em relação à data local atual).
  - Exibir chips rápidos para os 3 métodos mais usados (`PIX`, `BOLETO`, `BANK_TRANSFER`) + `<Select>` compacto para todos os métodos (mantendo o valor sincronizado).
  - Corrigir `createPaymentOnAccountSchema` em `accountSchemas.ts` com `.superRefine` para emitir erro no campo exato (`paymentDate` ou `paymentMethod`) quando faltante, e exibir a nota de pagamento integral de forma visível dentro da seção expandida.

### 6. Visibilidade multi-tenant, resumo pré-envio e acessibilidade WCAG 2.1 AA
- **Decisão:**
  - Ler `useAuthStore(state => state.user?.currentOrganization?.name)` em `AccountFormDialog` e exibir um `Chip` discreto no `DialogTitle` quando disponível.
  - Renderizar uma barra compacta de resumo acima do `DialogActions` sempre que houver valor positivo (`tabular-nums`): ex. `R$ 1.200,00 · 3x de R$ 400,00 · 1º venc. 15/05/2026 · Pendente` (ou `1ª paga via PIX` quando baixa inline estiver ativa).
  - Adicionar utilitário de cálculo de contraste (luminância relativa WCAG) para escolher texto escuro (`#111827`) ou branco (`#ffffff`) nos chips de tags coloridas, vinculando `labelId` em todos os `<Select>`, `aria-label` explícitos em todos os `IconButton` e alvos mínimos de `44x44px` em mobile/touch.

## Risks / Trade-offs

- **[Mudança de seletores em testes E2E existentes]** → Atualizar ou preservar `aria-label` / labels esperados pelos specs de `frontend/e2e/specs/full-stack/payables.spec.ts` e `receivables.spec.ts` (por exemplo, mantendo `"Criar"` como texto ou verificando exatamente o que os testes E2E buscam antes de renomear).
- **[Conversão de `paymentDate` (`YYYY-MM-DD`) para o backend]** → Verificar o formato exato esperado pelo DTO de criação de `payables`/`receivables` no backend (se aceita `YYYY-MM-DD` ou ISO completo) antes de serializar no submit, evitando rejeição por validação ou deslocamento de fuso horário.
- **[Complexidade de `AccountFormDialog.tsx`]** → Extrair subcomponentes locais bem delimitados (ex.: seletor rápido + prévia de parcelamento, barra de resumo pré-envio) para evitar que o arquivo cresça ainda mais além das 1.554 linhas atuais.
