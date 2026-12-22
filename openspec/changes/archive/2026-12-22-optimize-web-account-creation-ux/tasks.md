# Tasks

## 1. Integridade do campo monetário e validação de baixa

- [x] 1.1 Aprimorar `frontend/src/shared/components/CurrencyField.tsx` mantendo a digitação ATM, adicionando `placeholder="0,00"`, `fontVariantNumeric: 'tabular-nums'` e suporte a `onPaste` para valores com separador decimal explícito (`,` ou `.`); verificar que digitar `15000` continua formatando `150,00` e colar `1.500,50` ou `1500.50` produz `1.500,50`
- [x] 1.2 Corrigir a sincronização de valor e modo de parcelamento em `frontend/src/shared/components/AccountFormDialog.tsx` para zerar `amount` com `{ shouldDirty: true, shouldValidate: true }` quando `CurrencyField` for limpo, passar `{ shouldDirty: true }` ao alterar valor/parcelas e resetar `userInputMode` para `'total'` ao retornar para `1x`; verificar via teste/simulação que apagar `Valor *` impede envio com valor antigo e desativar parcelamento não trava em `"Valor por Parcela"`
- [x] 1.3 Atualizar `createPaymentOnAccountSchema` em `frontend/src/shared/schemas/accountSchemas.ts` com `.superRefine` para emitir erros no campo específico (`paymentDate` ou `paymentMethod`) e validar `paymentDate` em formato `YYYY-MM-DD` sem permitir data futura; verificar que enviar sem método marca apenas `paymentMethod` e sem data marca apenas `paymentDate`

## 2. Reestruturação em 3 zonas, parcelamento rápido e sugestões de histórico

- [x] 2.1 Reorganizar `AccountFormDialog.tsx` em layout compacto sem rótulos `"Obrigatório"`/`"Opcional"`: `Fornecedor/Cliente` (com foco automático) → `Categoria` e `Tags` logo abaixo → `Divider` → `Valor` e `Data de Vencimento` + seletor rápido `À vista | 2x | 3x | 6x | 12x | Outro` → `Observações` recolhida quando vazia (auto-expandida se houver texto) e baixa inline; manter cabeçalho, resumo e barra de ações fixos na viewport web (`maxHeight: 90dvh` com rolagem apenas no `DialogContent`) e foco automático no primeiro campo inválido ao tentar enviar
- [x] 2.2 Extrair/implementar a prévia compacta de parcelamento com dígitos tabulares e `Collapse` `"Ver cronograma das N parcelas"` sem animação de hover clicável nos itens somente leitura; verificar em desktop e mobile web que selecionar `12x` mantém o diálogo compacto e o cronograma abre sob demanda
- [x] 2.3 Substituir o flash temporário de categoria e os ícones mudos `ContentCopy` por legenda discreta `"Sugerida da última conta"` (`aria-live="polite"`), chips facilitadores clicáveis com prévia (`Usar último: R$ ...` e `Usar últimas tags: ...`) e proteção no modo duplicação para não sobrescrever `categoryId`; verificar que duplicar conta mantém sua categoria original e que ignorar sugestões não bloqueia o preenchimento manual

## 3. Baixa inline simplificada (`InlinePaymentForm`)

- [x] 3.1 Refatorar `frontend/src/shared/components/InlinePaymentForm.tsx` para permanecer sempre visível em modo criação com `Switch` explícito (`"Já foi pago agora?"` / `"Já foi recebido agora?"`), orientando inline quando `amount <= 0` e sem desabilitar silenciosamente o botão `"Criar"`; verificar que ativar/desativar o toggle sem valor ou com parcelas nunca trava o submit sem mensagem clara
- [x] 3.2 Simplificar os controles da baixa inline: pré-selecionar a 1ª parcela (ou única) ao ativar, adicionar `"Selecionar todas"` / `"Desmarcar todas"` para contas parceladas, trocar `paymentDate` para `type="date"` (padrão Hoje, serializando para o formato esperado pelo backend no submit), adicionar chips rápidos (`PIX`, `Boleto`, `Transferência`) sincronizados com o `<Select>` de métodos e tornar visível a nota sobre pagamento integral na criação; verificar que uma baixa via PIX na criação completa em 2 cliques e persiste corretamente na API

## 4. Contexto multi-tenant, resumo pré-envio, "Criar e nova" e acessibilidade WCAG 2.1 AA

- [x] 4.1 Exibir o nome da organização ativa (`useAuthStore`) no cabeçalho do `AccountFormDialog`, adicionar a faixa de resumo financeiro em 1 linha (`tabular-nums`) acima do `DialogActions` e suportar envio via `Ctrl/Cmd+Enter`; verificar que o resumo reflete em tempo real valor, parcelamento, 1º vencimento e baixa inline
- [x] 4.2 Implementar o fluxo `"Criar e nova"` conectando `AccountFormDialog`, `PayableFormDialog`, `ReceivableFormDialog`, `PayablesPage` e `ReceivablesPage` para manter o modal aberto após criação bem-sucedida, limpar todos os campos e devolver o foco para `Fornecedor/Cliente *`; verificar criando duas contas consecutivas em Pagar e em Receber
- [x] 4.3 Aplicar correções WCAG 2.1 AA em `AccountFormDialog` e `InlinePaymentForm`: cálculo automático de contraste de texto (`>= 4.5:1`) em chips de tags coloridas, `aria-label` em todos os `IconButton`, `labelId` em todos os `<Select>` e alvos mínimos de `44x44px` em controles touch; verificar navegação completa via teclado e ausência de avisos de acessibilidade nos controles do formulário

## 5. Validação integrada

- [x] 5.1 Executar `cd frontend && npm run build` e validar a tipagem e o bundle de produção sem erros
- [x] 5.2 Executar e ajustar, se necessário, os testes E2E relevantes (`frontend/e2e/specs/full-stack/payables.spec.ts` e `receivables.spec.ts`) cobrindo criação rápida, `"Criar e nova"`, sugestões de histórico, limpeza de `CurrencyField`, duplicação e baixa inline com data simples
