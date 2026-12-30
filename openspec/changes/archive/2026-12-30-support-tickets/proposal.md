# Proposal

## Why

Atualmente os usuários do PayTrack não possuem um canal estruturado dentro da aplicação para reportar bugs, sugerir melhorias ou enviar feedback diretamente ao administrador do sistema (`SystemAdmin`), o que dificulta a triagem, o registro de decisões e a rastreabilidade de demandas de produto. Criar um sistema de tickets baseado em protocolo limitado (Abertura, Resposta, Réplica e Tréplica no máximo, com decisão administrativa fundamentada) resolve essa lacuna sem transformar o suporte em um bate-papo contínuo.

## What Changes

- Introduzir persistência de tickets de suporte e suas interações (protocolo sequencial legível, tipo, status, decisão, motivo estruturado, contexto organizacional/rota e histórico de até 4 peças exclusivamente textuais) via migração Prisma versionada.
- Criar endpoints autenticados no `backend/` para que qualquer usuário autenticado abra tickets pessoais, liste e acompanhe seus próprios tickets (independentemente da organização ativa) e envie sua réplica única quando o administrador solicitar esclarecimento.
- Criar endpoints administrativos sob `SystemAdminGuard` (`/admin/tickets`) para listagem filtrável, contagem de pendentes, visualização completa do protocolo e envio da 1ª resposta (pedir esclarecimento ou decidir e encerrar) e da tréplica final (decisão obrigatória com encerramento).
- Criar a experiência web responsiva (desktop e mobile web) em `frontend/` seguindo as diretrizes da skill `impeccable` (modo Operate + Adapt) e a casca `mobile-web-shell`:
  - Área **Meus Tickets** acessível pela navegação principal no desktop e pelo Drawer `Mais` no mobile web, com abertura de ticket em diálogo `fullScreen` no mobile, filtros por turno/status e linha do tempo de protocolo (sem estética de chat).
  - Novo card **Tickets** no painel `/admin` (`AdminDashboardPage`) e tela `/admin/tickets` orientada a triagem (fila de pendentes, filtros, painel de contexto e formulário adaptativo ao turno de Resposta vs Tréplica).
- Fora de escopo nesta versão: aplicativo nativo (`mobile/` e `bff-mobile/`), anexos/upload de imagens, notificações por e-mail/push e visibilidade compartilhada do ticket com outros membros da organização.

## Capabilities

### New Capabilities
- `support-tickets`: Canal estruturado de comunicação entre usuários autenticados e administradores do sistema para registro de bugs, melhorias e feedback, com fluxo limitado a Abertura, Resposta, Réplica e Tréplica, encerramento imediato após decisão administrativa (`Acatado` ou `Recusado` com motivo) e experiência web responsiva (desktop e mobile web).

### Modified Capabilities
<!-- Nenhuma capability existente tem seus requisitos alterados; a implementação apenas respeita as convenções já estabelecidas em mobile-web-shell e tenant-rbac-and-isolation. -->

## Impact

- **Backend (`backend/`):** Novo schema e migração Prisma (`support_tickets` e `support_ticket_messages` ou modelo equivalente + enums), novo repositório em `src/infrastructure/database/repositories/`, novo módulo NestJS `src/modules/tickets/` (controllers de usuário e admin, serviço, DTOs e testes unitários/E2E).
- **Frontend (`frontend/`):** Nova feature `src/features/tickets/` (páginas de usuário e admin, componentes de linha do tempo de protocolo, formulário de abertura e painel de decisão), integração na navegação (`MainLayout`, `AdminLayout`, `AdminDashboardPage`, rotas) e testes E2E Playwright (desktop e mobile web).
- **Sem impacto:** `mobile/` e `bff-mobile/` permanecem inalterados nesta entrega.
