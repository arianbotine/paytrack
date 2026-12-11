# system-settings Specification

## Purpose

Define o contrato base de configurações globais e feature flags do PayTrack, mantendo persistência singleton, controle de acesso administrativo, validação estrita de entrada e exibição na interface administrativa prontos para futuras flags sem manter campos legados.

## ADDED Requirements

### Requirement: Consulta de feature flags globais por usuários autenticados
A API SHALL expor as feature flags globais ativas em `GET /api/system-settings/features` para qualquer usuário autenticado, garantindo a existência do registro singleton global e retornando apenas as flags atualmente suportadas (objeto vazio `{}` enquanto nenhuma flag estiver definida).

#### Scenario: Consulta autenticada sem flags cadastradas
- **WHEN** um usuário autenticado envia `GET /api/system-settings/features`
- **THEN** o sistema responde com status `200`, retorna o objeto `{}` sem o campo legado `aiQueryChatEnabled` e garante que o registro singleton `global` existe persistido no banco de dados

#### Scenario: Bloqueio de consulta sem autenticação
- **WHEN** um cliente não autenticado envia `GET /api/system-settings/features`
- **THEN** o sistema responde com status `401`

### Requirement: Administração de configurações globais restrita a system admins
A API SHALL restringir `GET /api/admin/system-settings` e `PATCH /api/admin/system-settings` exclusivamente a usuários autenticados com permissão de administrador do sistema, garantindo a existência do registro singleton global e rejeitando campos não declarados no contrato.

#### Scenario: Bloqueio de acesso administrativo para não autenticados e usuários comuns
- **WHEN** um cliente não autenticado ou um usuário autenticado sem perfil de administrador do sistema envia `GET` ou `PATCH` para `/api/admin/system-settings`
- **THEN** o sistema responde com `401` para requisições sem autenticação e `403` para usuários comuns

#### Scenario: Consulta e atualização administrativa com payload vazio válido
- **WHEN** um administrador do sistema envia `GET /api/admin/system-settings` ou `PATCH /api/admin/system-settings` com corpo `{}`
- **THEN** o sistema responde com status `200`, retorna `{}` e mantém o registro singleton `global` persistido

#### Scenario: Rejeição de campos desconhecidos ou legados na atualização
- **WHEN** um administrador do sistema envia `PATCH /api/admin/system-settings` contendo campos não suportados, incluindo o campo legado `aiQueryChatEnabled`
- **THEN** o sistema rejeita a requisição com status `400`

### Requirement: Interface administrativa preparada para futuras configurações globais
A aplicação web SHALL preservar a rota administrativa `/admin/system-settings` acessível pela navegação do painel administrativo, consultando o estado atual das configurações globais e exibindo um estado vazio informativo em português quando não houver flags cadastradas, sem controles ou textos do antigo chat analítico.

#### Scenario: Exibição de estado vazio na tela administrativa de configurações
- **WHEN** um administrador do sistema acessa `/admin/system-settings` e nenhuma flag global está definida no contrato atual
- **THEN** a página carrega o estado retornado pela API e exibe um estado vazio informativo indicando que não há configurações globais ou feature flags disponíveis no momento, sem exibir interruptores ou referências ao chat analítico
