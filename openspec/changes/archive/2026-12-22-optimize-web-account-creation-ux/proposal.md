# Proposal

## Why

O formulário web de criação de Contas a Pagar e Contas a Receber (`AccountFormDialog`) mistura os 3 campos obrigatórios com campos opcionais sem hierarquia visual, sem sinalização de obrigatoriedade e sem otimização de teclado, aumentando o tempo de lançamento diário e o risco de erros financeiros (como valor antigo retido ao limpar o campo de moeda, contexto multi-tenant invisível no modal e armadilhas de estado em parcelamento e baixa inline). Reestruturar essa experiência reduz o tempo de lançamento para poucos segundos e torna o contrato financeiro inequívoco antes da confirmação.

## What Changes

- Reorganizar `AccountFormDialog` com **fluxo operacional limpo, compacto e sem rótulos ruidosos de "Obrigatório"/"Opcional"**:
  1. **Identificação e Classificação (topo):** `Fornecedor/Cliente` (com foco automático) seguido imediatamente por `Categoria` e `Tags` lado a lado — acompanhando o fluxo causal em que selecionar o fornecedor/cliente sugere automaticamente a última categoria (`"Sugerida da última conta"` + `aria-live`) e desbloqueia as sugestões de valor e tags sem saltos visuais.
  2. **Valores e Vencimento (centro):** `Valor` (mantendo digitação estilo ATM + `placeholder="0,00"` + `tabular-nums` + colagem decimal inteligente + chip discreto `Usar último: R$ ...`) e `Data de Vencimento` lado a lado, seguidos pelo seletor rápido de parcelas (`À vista`, `2x`, `3x`, `6x`, `12x`, `Outro`) com prévia compacta e cronograma expansível sob demanda.
  3. **Complementos leves (base do conteúdo):** `Observações` recolhida quando vazia (`"+ Adicionar observação"`, expandida automaticamente se já houver conteúdo em edição/duplicação) e baixa inline (`"Já foi pago agora?"` / `"Já foi recebido agora?"`) sempre visível como toggle explícito, sem desaparecer quando `valor === 0` nem desabilitar silenciosamente o botão `"Criar"`.
- **Ergonomia de viewport no diálogo web:** fixar cabeçalho no topo e faixa de resumo + botões de ação (`Cancelar`, `Criar e nova`, `Criar`) sempre visíveis na base do modal (`maxHeight: 90dvh` com rolagem interna restrita ao `DialogContent`), removendo caixas aninhadas excessivas para que o formulário padrão caiba confortavelmente na tela sem exigir rolagem até os botões.
- **Direcionamento discreto na validação:** evitar o uso de termos `"Obrigatório"` / `"Opcional"` e asteriscos ruidosos nos rótulos; quando o usuário tentar enviar faltando algum campo essencial, o formulário direciona o foco automaticamente para o primeiro campo pendente com mensagem clara inline.
- Simplificar `InlinePaymentForm` para operação rápida: troca de `datetime-local` por data simples (`type="date"`, padrão Hoje, enviando timestamp ISO no payload), chips rápidos para métodos mais frequentes (`PIX`, `Boleto`, `Transferência`, `Outro`), ação `"Selecionar todas"` para contas parceladas e exibição real da regra de pagamento integral.
- Adicionar fluxos de velocidade e segurança no modal:
  - Identificação da organização ativa no cabeçalho do formulário.
  - Faixa de resumo financeiro em 1 linha (`tabular-nums`) acima das ações finais.
  - Atalho `Ctrl/Cmd+Enter` para envio e ação **"Criar e nova"** que salva, exibe confirmação, limpa o formulário e devolve o foco a `Fornecedor/Cliente *`.
- Corrigir bugs de integridade de estado e acessibilidade (WCAG 2.1 AA): sincronização de `CurrencyField` ao limpar valor, reset de `userInputMode` ao desmarcar parcelamento, preservação de `categoryId` no modo duplicação, separação de path de erro Zod em `accountSchemas.ts`, `shouldDirty: true` em atualizações programáticas de valor/parcelas, contraste de chips de tags e rótulos `aria-label`/`labelId`.

## Capabilities

### New Capabilities
- `accounts-web-creation-ux`: Experiência otimizada de criação e edição de Contas a Pagar e Contas a Receber na Web, cobrindo hierarquia em 3 zonas (obrigatórios, classificação opcional frequente e detalhes complementares recolhidos), lançamento em sequência ("Criar e nova"), sugestões facilitadoras de histórico, resumo financeiro pré-envio, baixa inline simplificada e confiabilidade de estado/acessibilidade do formulário.

### Modified Capabilities
<!-- Nenhum requisito existente precisa ser alterado; as melhorias de confiabilidade, duplicação, descarte e acessibilidade reforçam integralmente os contratos já definidos em `accounts-daily-productivity-workflows` e `accounts-web-reliability-and-polish`. -->

## Impact

- **Frontend (`frontend/src/shared/components/`):** `AccountFormDialog.tsx`, `InlinePaymentForm.tsx`, `CurrencyField.tsx`.
- **Frontend (`frontend/src/shared/schemas/`):** `accountSchemas.ts`.
- **Frontend (`frontend/src/features/payables/` e `receivables/`):** `PayableFormDialog.tsx`, `ReceivableFormDialog.tsx`, `PayablesPage.tsx`, `ReceivablesPage.tsx` (suporte ao fluxo "Criar e nova" mantendo o diálogo aberto após sucesso).
- **Testes:** Atualização/ampliação de testes unitários e E2E (`frontend/e2e/specs/full-stack/payables.spec.ts` e `receivables.spec.ts`) para cobrir os novos fluxos e invariantes.
- **Backend / Banco de dados / Mobile:** Sem alterações de API, schema Prisma ou app mobile nesta change.
