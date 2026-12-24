# Proposal

## Why

A integração atual com o Google Calendar na aplicação web expõe termos técnicos (`Integrações`, fusos IANA crus como `America/Sao_Paulo`, `"Notificação (popup)"`, mensagens OAuth técnicas) e excesso de controles abertos tanto na primeira conexão quanto na criação de contas, criando atrito para gestores financeiros e contadores não técnicos. Além disso, ao acessar a aplicação web pelo celular, o fluxo está incompleto: a página não aparece no menu `Mais`, não há seleção múltipla em lote nos cards mobile, os indicadores de status e erro dependem de tooltip/hover (inadequado para toque), os diálogos não usam tela cheia mobile e links `target="_blank"` quebram a continuidade do OAuth no navegador móvel.

## What Changes

- **Descoberta e nomenclatura orientadas ao negócio**:
  - Substituir o rótulo técnico `"Integrações"` na navegação por **`Google Calendar`** (e título da página **`Lembretes no Google Calendar`**), mantendo a rota `/integrations` intacta para preservar compatibilidade com callbacks OAuth e links existentes.
  - Exibir o acesso ao **`Google Calendar`** diretamente no menu lateral (sidebar desktop e drawer `Mais` no mobile), além do menu do perfil, com indicador discreto quando houver necessidade de reconexão.
- **Experiência simplificada e livre de jargões em `/integrations`**:
  - **Onboarding em 1 clique**: no estado desconectado, apresentar um preview realista de como o lembrete aparece na agenda e a ação primária **`Conectar com Google`**, deixando a personalização do nome da agenda recolhida sob ação discreta em vez de um campo obrigatório antes do primeiro uso.
  - **Preferências em camadas e controles humanos**:
    - Seletores visuais tocáveis para canal de alerta (**`Notificação`**, **`E-mail`**, **`Ambos`**) sem o jargão `"popup"`.
    - Mapeamento amigável de fusos horários brasileiros (ex.: `Horário de Brasília (SP, RJ, MG, Sul, NE)`, `Horário de Manaus (AM, RO, RR, MT, MS)`, `Horário do Acre (AC)`, `Fernando de Noronha`), com detecção automática do dispositivo.
    - Agrupamento de ajustes secundários (**nome da agenda**, **fuso horário**, **verificar conexão** e **desconectar**) dentro de uma seção recolhível **"Opções avançadas"**, removendo a ansiedade visual de barra de validação contínua em primeiro plano.
    - Mensagens de erro de OAuth e status reescritas em português claro e orientado à próxima ação.
- **Formulário de criação de conta mais leve (`CalendarReminderSection`)**:
  - Quando o lembrete estiver ativo na criação de contas, exibir um resumo compacto em uma linha (ex.: `"Avisar 1 dia antes às 09:00"`) com ação discreta **`Alterar`** para expandir horário e antecedências apenas quando o usuário desejar sobrescrever o padrão.
- **Habilitação completa e adaptada no Mobile Web** *(fora de escopo: aplicativo nativo `mobile/`)*:
  - **Seleção em lote nos cards mobile**: adicionar modo de seleção múltipla nas listagens mobile de Contas a Pagar e Contas a Receber, preservando o atalho individual no menu `⋮` do card.
  - **Barra de lote adaptada ao mobile**: posicionar `BatchSelectionBar` acima da `BottomNavigation` respeitando `env(safe-area-inset-bottom)` e alvos táteis mínimos de `44px`.
  - **Status e recuperação sem hover**: substituir indicadores dependentes de `<Tooltip>` em viewports mobile por chips/etiquetas legíveis e ações tocáveis de `>= 44px` (incluindo reenvio de lembrete com falha e acesso direto à reconexão).
  - **Diálogos no padrão `mobile-web-shell`**: adaptar `AddAccountCalendarReminderDialog` e o diálogo de desconexão para `fullScreen` no mobile, com cabeçalho fixo com botão fechar (`X`), corpo rolável, rodapé fixo com botões `>= 44px` + `safe-area` e campos com fonte `>= 16px` (anti-zoom iOS).
  - **Navegação contínua no mobile**: evitar `target="_blank"` ao abrir `/integrations` a partir de fluxos mobile, usando navegação integrada para não perder contexto no navegador do celular.

## Capabilities

### New Capabilities

_(Nenhuma — a mudança aprimora a experiência e a cobertura mobile web da capacidade existente.)_

### Modified Capabilities

- `google-calendar-reminders`: atualiza os requisitos de descoberta/nomenclatura, experiência não técnica de conexão e preferências em `/integrations`, formulário compacto na criação de contas, e habilitação completa do fluxo (individual, lote, feedback tátil e diálogos) na aplicação web acessada por dispositivos móveis.

## Impact

- **Frontend (`frontend/src/`)**:
  - Navegação: `shared/components/Layout/MainLayout.tsx` (novo item `Google Calendar` no menu lateral / `Mais`, atualização de `routeTitles` e rótulo no menu do perfil).
  - Página e preferências: `features/integrations/pages/IntegrationsPage.tsx`, `features/integrations/components/GoogleCalendarCard.tsx`, `features/integrations/components/ReminderOffsetsSelector.tsx`, novo utilitário de formatação amigável de fusos horários.
  - Fluxo em contas e mobile web: `features/integrations/components/CalendarReminderSection.tsx`, `features/integrations/components/AddAccountCalendarReminderDialog.tsx`, `features/integrations/components/AccountCalendarBadge.tsx`, `features/integrations/components/InstallmentCalendarBadge.tsx`, `shared/components/AccountsTable.tsx`, `shared/components/BatchSelectionBar.tsx`, `features/payables/pages/PayablesPage.tsx`, `features/receivables/pages/ReceivablesPage.tsx`.
- **Backend / Banco de dados / App nativo (`mobile/`)**: sem alterações de schema, contratos de API ou código nativo.
- **Testes**: build do frontend (`cd frontend && npm run build`) e cenários E2E Playwright cobrindo desktop e mobile web (`390x844` / `360x800`).
