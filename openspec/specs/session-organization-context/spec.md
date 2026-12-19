# session-organization-context Specification

## Purpose

Definir o contrato comportamental de persistência da última organização acessada por usuário, resolução automática determinística do contexto organizacional em login e renovação de sessão, e proteção de rotas multi-tenant na aplicação web para evitar erros de organização ausente em acessos diretos.

## Requirements

### Requirement: Persistência da última organização acessada pelo usuário

O sistema SHALL persistir a referência da última organização acessada por cada usuário e atualizá-la sempre que uma organização for selecionada explicitamente (incluindo troca de organização e resgate de código de convite) ou resolvida automaticamente na criação ou renovação da sessão. A referência MUST aceitar valor nulo quando o usuário ainda não tiver acessado nenhuma organização ou quando a organização referenciada for excluída.

#### Scenario: Seleção explícita de organização registra o último contexto
- **WHEN** um usuário autenticado seleciona uma organização ativa via `POST /api/auth/select-organization`
- **THEN** o sistema registra essa organização como a última organização acessada pelo usuário e retorna tokens escopados nessa organização

#### Scenario: Resgate de código de acesso registra o último contexto
- **WHEN** um usuário autenticado resgata um código de convite válido via `POST /api/auth/redeem-invite-code`
- **THEN** o sistema vincula o usuário, seleciona a organização do convite e a registra como a última organização acessada pelo usuário

#### Scenario: Exclusão da organização não quebra o registro do usuário
- **WHEN** uma organização referenciada como última organização acessada é removida do banco de dados
- **THEN** a referência no usuário é limpa automaticamente para `null` sem impedir futuras autenticações

### Requirement: Resolução automática determinística do contexto organizacional na autenticação e renovação de sessão

Ao emitir ou renovar uma sessão (`POST /api/auth/login`, `POST /api/auth/google` e `POST /api/auth/refresh`), o sistema SHALL resolver a organização ativa validando atividade e acesso na ordem: organização do refresh token (apenas em refresh), última organização acessada persistida, única organização ativa vinculada ou `currentOrganization` ausente. O sistema MUST nunca selecionar uma organização inativa ou com vínculo revogado.

#### Scenario: Renovação de sessão sem organização no token recupera a última organização acessada
- **WHEN** um usuário autenticado com múltiplas organizações ativas chama `POST /api/auth/refresh` com um refresh token sem `organizationId`, mas possui uma última organização acessada ainda ativa e acessível
- **THEN** o sistema emite o novo `accessToken` e `refreshToken` já escopados nessa última organização e retorna `user.currentOrganization` preenchido

#### Scenario: Renovação de sessão após revogação ou desativação da organização do token
- **WHEN** um usuário chama `POST /api/auth/refresh` com `organizationId` de uma organização que foi desativada ou da qual perdeu acesso, e possui exatamente uma outra organização ativa vinculada
- **THEN** o sistema descarta a organização inválida, seleciona automaticamente a única organização ativa restante, atualiza a última organização acessada e retorna os novos tokens escopados nela

#### Scenario: Renovação de sessão após perda de acesso com múltiplas organizações restantes
- **WHEN** um usuário chama `POST /api/auth/refresh` com `organizationId` inválido/revogado, sem outra última organização válida, e possui duas ou mais organizações ativas disponíveis
- **THEN** o sistema retorna sessão válida com `currentOrganization` ausente e `availableOrganizations` contendo as organizações ativas disponíveis

#### Scenario: Login normal pré-seleciona a última organização acessada para usuário multi-organização
- **WHEN** um usuário pertencente a duas ou mais organizações ativas realiza login via `POST /api/auth/login` ou `POST /api/auth/google` e possui uma última organização acessada ainda ativa e acessível
- **THEN** o sistema emite tokens já escopados nessa organização e retorna `user.currentOrganization` preenchido sem exigir passagem pela tela de seleção

#### Scenario: Usuário sem organizações permanece sem organização selecionada
- **WHEN** um usuário sem organizações ativas vinculadas realiza login ou renovação de sessão
- **THEN** o sistema retorna sessão autenticada com `currentOrganization` ausente e `availableOrganizations` vazio

#### Scenario: SystemAdmin com última organização válida recebe contexto restaurado
- **WHEN** um usuário com `isSystemAdmin: true` realiza login ou renovação de sessão e possui uma última organização acessada que permanece ativa
- **THEN** o sistema restaura essa organização como `currentOrganization` com papel `OWNER`

### Requirement: Proteção de rotas multi-tenant e redirecionamento automático na aplicação web

A aplicação web SHALL impedir a renderização do layout multi-tenant e de suas rotas filhas quando o usuário autenticado não possuir `currentOrganization`, redirecionando automaticamente para o mesmo destino do fluxo normal de login (`/select-organization` para seleção ou onboarding por código, ou `/admin` para administrador do sistema sem organizações) e preservando a rota pretendida para retorno após a seleção.

#### Scenario: Acesso direto a `/dashboard` com sessão válida e sem organização para usuário sem empresas
- **WHEN** um usuário comum autenticado sem organizações acessa diretamente `/dashboard`
- **THEN** a aplicação não monta o dashboard nem dispara requisições multi-tenant e redireciona automaticamente para `/select-organization` exibindo o onboarding por código de acesso

#### Scenario: Acesso direto a `/payables` com sessão válida e sem organização para usuário com múltiplas empresas
- **WHEN** um usuário autenticado com duas ou mais organizações e sem `currentOrganization` acessa diretamente `/payables`
- **THEN** a aplicação redireciona automaticamente para `/select-organization` sem exibir erro `403`, e após o usuário selecionar uma organização, navega para `/payables`

#### Scenario: Acesso direto a `/dashboard` com sessão válida para SystemAdmin sem organizações
- **WHEN** um usuário `isSystemAdmin: true` sem organizações disponíveis acessa diretamente `/dashboard`
- **THEN** a aplicação redireciona automaticamente para `/admin` sem exibir erro `403`

#### Scenario: Acesso direto a `/dashboard` quando o backend recupera a última organização no bootstrap
- **WHEN** um usuário com última organização válida acessa diretamente `/dashboard` e o bootstrap chama `POST /api/auth/refresh`
- **THEN** o backend retorna `currentOrganization` preenchido e a aplicação renderiza `/dashboard` diretamente sem redirecionamentos intermediários nem erros

### Requirement: Estabilidade de bootstrap na página de seleção de organização

A página `/select-organization` SHALL aguardar a conclusão do bootstrap inicial de autenticação antes de decidir redirecionar o usuário para `/login`, evitando redirecionamentos prematuros durante recarregamento direto da página.

#### Scenario: Recarregamento direto de `/select-organization` com cookie de refresh válido
- **WHEN** o usuário recarrega a página diretamente em `/select-organization` enquanto `isBootstrapping` está ativo e o cookie de refresh é válido
- **THEN** a aplicação exibe indicador de carregamento até o bootstrap finalizar e mantém o usuário em `/select-organization` (ou redireciona para `/dashboard` caso o bootstrap já tenha restaurado `currentOrganization`)

#### Scenario: Acesso a `/select-organization` sem sessão válida após bootstrap
- **WHEN** o bootstrap finaliza sem autenticação válida em `/select-organization`
- **THEN** a aplicação redireciona o usuário para `/login`
