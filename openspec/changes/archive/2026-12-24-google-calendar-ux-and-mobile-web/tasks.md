# Tasks

## 1. Navegação, nomenclatura e utilitários de linguagem humana

- [x] 1.1 Criar `frontend/src/features/integrations/utils/timeZoneLabels.ts` com mapeamento amigável dos fusos horários brasileiros (`America/Sao_Paulo`, `America/Manaus`, `America/Belem`, `America/Fortaleza`, `America/Recife`, `America/Cuiaba`, `America/Rio_Branco`, `America/Noronha`, `UTC`) e fallback legível para qualquer fuso detectado pelo navegador; verificar via `cd frontend && npm run build` que tipagem e exportações compilam sem erros.
- [x] 1.2 Atualizar `frontend/src/shared/components/Layout/MainLayout.tsx` para adicionar o item **"Google Calendar"** no menu lateral (sidebar desktop e drawer **`Mais`** no mobile web), atualizar `routeTitles['/integrations']` para **`Google Calendar`** e o item do menu do perfil para **"Google Calendar"**, exibindo indicador discreto de atenção quando o status for `REAUTH_REQUIRED`; verificar em desktop e viewport mobile (`390x844`) que o item aparece na sidebar, no menu `Mais` e no perfil, navegando para `/integrations`.
- [x] 1.3 Reescrever as mensagens de erro OAuth e o cabeçalho de `frontend/src/features/integrations/pages/IntegrationsPage.tsx` (título **"Lembretes no Google Calendar"** e subtítulo orientado ao benefício, sem jargões como `"permissão offline"` ou `"state inválido"`); verificar por inspeção e build que todos os motivos de erro exibem textos claros em português.

## 2. Redesenho simplificado da tela `/integrations`

- [x] 2.1 Redesenhar o estado `DISCONNECTED` em `frontend/src/features/integrations/components/GoogleCalendarCard.tsx` com preview realista de um lembrete de vencimento no Google Calendar, garantias concisas de privacidade/sincronização, CTA primário **"Conectar com Google"** em 1 clique e personalização opcional do nome da agenda recolhida sob ação discreta; verificar visualmente em desktop e mobile (`390x844`) ausência de overflow horizontal e campos com fonte `>= 16px`.
- [x] 2.2 Redesenhar o estado conectado (`ACTIVE` / `REAUTH_REQUIRED`) em `frontend/src/features/integrations/components/GoogleCalendarCard.tsx` com validação silenciosa ao abrir, switch de ativação automática em destaque, seletor visual tocável (`ToggleButtonGroup`) para canal de alerta (**"Notificação"**, **"E-mail"**, **"Ambos"**), horário padrão + chips de antecedência, e seção recolhível **"Opções avançadas"** contendo nome da agenda, fuso horário amigável, **"Verificar conexão agora"** e **"Desconectar"**; verificar que alterar preferências habilita **"Salvar alterações"** e persiste corretamente.
- [x] 2.3 Adaptar o diálogo de desconexão em `frontend/src/features/integrations/components/GoogleCalendarCard.tsx` para `fullScreen` em mobile web com cabeçalho fixo com botão fechar (`X`), rodapé fixo com botões `>= 44px` e `env(safe-area-inset-bottom)`; verificar em viewport `390x844` que o diálogo ocupa 100% da tela sem cantos arredondados e sem cortes.

## 3. Fluxo compacto na criação de conta e diálogo de agendamento mobile-ready

- [x] 3.1 Simplificar `frontend/src/features/integrations/components/CalendarReminderSection.tsx` para exibir resumo compacto em 1 linha quando ativo (`"Avisar <antecedências> às <horário>"` + botão discreto **"Alterar"** expandindo horário e `ReminderOffsetsSelector` sob demanda) e navegar na mesma aba (`useNavigate`) para `/integrations` no mobile web (mantendo `target="_blank"` no desktop); verificar no diálogo de criação de Conta a Pagar e Conta a Receber em desktop e mobile.
- [x] 3.2 Adaptar `frontend/src/features/integrations/components/AddAccountCalendarReminderDialog.tsx` ao padrão `mobile-web-shell` (`fullScreen` no mobile com cabeçalho fixo com `X`, corpo rolável, rodapé fixo com botões `>= 44px` + `safe-area`, inputs `>= 16px`), trocar o dropdown de canal pelo seletor visual tocável (`Notificação`, `E-mail`, `Ambos`) e usar navegação na mesma aba no mobile para reconexão; verificar nos fluxos individual e em lote em `390x844`.

## 4. Habilitação completa na listagem mobile web (seleção em lote e feedback tátil)

- [x] 4.1 Atualizar `frontend/src/features/integrations/components/AccountCalendarBadge.tsx` e `frontend/src/features/integrations/components/InstallmentCalendarBadge.tsx` para que em viewport mobile exibam chips/rótulos legíveis sem depender de hover/tooltip e ações táteis `>= 44px` para reenviar lembretes com falha (`FAILED`) ou navegar para reconectar (`REAUTH_REQUIRED`); verificar em `390x844` que todos os estados (`SYNCED`, `PARTIAL`, `FAILED`, `REAUTH_REQUIRED`) são legíveis e acionáveis por toque.
- [x] 4.2 Habilitar modo de seleção múltipla nos cards mobile de `frontend/src/shared/components/AccountsTable.tsx` (botão **"Selecionar"** no topo da listagem mobile quando `canRegisterPayment || onAddCalendarReminder`, exibindo checkboxes táteis `>= 44px` nos cards elegíveis sem poluir o estado padrão de leitura e mantendo o atalho individual no menu `⋮`); verificar seleção individual, múltipla e saída do modo de seleção em Contas a Pagar e Contas a Receber.
- [x] 4.3 Atualizar `frontend/src/shared/components/BatchSelectionBar.tsx` para posicionar a barra flutuante acima da `BottomNavigation` no mobile web (`bottom: calc(68px + env(safe-area-inset-bottom))`), com botões de altura mínima `44px` e layout sem sobreposição ou overflow em `360x800` e `390x844`; verificar seleção em lote + abertura de `AddAccountCalendarReminderDialog` no mobile web.

## 5. Validação integrada e cobertura E2E

- [x] 5.1 Atualizar e adicionar cenários E2E Playwright em `frontend/e2e/specs/mocked/` cobrindo: acesso a **Google Calendar** pelo menu `Mais` no mobile (`390x844` e `360x800`), onboarding simplificado e preferências em camadas (fuso amigável e canal sem `"popup"`), criação de conta com resumo compacto, seleção em lote nos cards mobile com barra acima da `BottomNavigation` e diálogo `fullScreen`; verificar execução da suíte E2E afetada.
- [x] 5.2 Executar `cd frontend && npm run build` e validar `openspec validate google-calendar-ux-and-mobile-web` garantindo build limpo e zero erros de validação.

## Workflow follow-up

- Após implementação e revisão concluídas, arquivar a change com `openspec archive` e sincronizar o delta para `openspec/specs/google-calendar-reminders/spec.md`.
