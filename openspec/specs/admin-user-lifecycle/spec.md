# admin-user-lifecycle Specification

## Purpose

Definir o contrato comportamental da gestão de ciclo de vida de usuários no painel administrativo do PayTrack, abrangendo listagem com datas e ordenação, remoção de vínculo organizacional, inativação/reativação, exclusão total permanente (incluindo contas OAuth), proteção absoluta de administradores do sistema e bloqueio imediato de requisições após revogação.

## Requirements

### Requirement: Listagem administrativa de usuários com datas e ordenação
O sistema SHALL retornar, na listagem administrativa de usuários (`GET /admin/users`), as datas de cadastro (`createdAt`) e último acesso (`lastLoginAt`), o status (`isActive`), o indicador de administrador (`isSystemAdmin`) e as organizações vinculadas. A ordenação padrão SHALL ser por `lastLoginAt` do mais recente ao mais antigo, posicionando registros sem acesso ao final.

#### Scenario: Ordenação padrão por último acesso
- **WHEN** o administrador do sistema abre a tela de usuários no painel administrativo
- **THEN** a tabela exibe as colunas de Status, Cadastro e Último acesso
- **AND** os usuários são exibidos ordenados por último acesso do mais recente para o mais antigo
- **AND** usuários que nunca acessaram (`lastLoginAt` nulo) exibem indicação clara ("Nunca acessou") e aparecem ao final da lista

#### Scenario: Alternância de ordenação por data de cadastro ou último acesso
- **WHEN** o administrador clica no cabeçalho ordenável de Cadastro ou Último acesso
- **THEN** a listagem reordena os registros conforme a coluna e direção selecionadas (crescente ou decrescente)
- **AND** na ordenação por último acesso, registros sem data de acesso permanecem ao final da lista

---

### Requirement: Inativação e reativação administrativa de usuários
O sistema SHALL permitir que um administrador do sistema inative ou reative um usuário via `PATCH /admin/users/:userId` informando `isActive`. O sistema MUST impedir que o administrador inative a si mesmo e MUST impedir a inativação do último administrador do sistema ativo.

#### Scenario: Inativação de usuário comum
- **WHEN** o administrador confirma a inativação de um usuário ativo diferente de si mesmo
- **THEN** o usuário passa a ter `isActive: false`
- **AND** a tela atualiza o status exibido para "Inativo" e exibe notificação de confirmação
- **AND** o usuário mantém seu cadastro e vínculos organizacionais preservados para eventual reativação

#### Scenario: Reativação de usuário inativo
- **WHEN** o administrador aciona a reativação de um usuário inativo
- **THEN** o usuário passa a ter `isActive: true` e volta a poder autenticar normalmente

#### Scenario: Bloqueio de auto-inativação
- **WHEN** o administrador tenta inativar o próprio usuário
- **THEN** a API rejeita a operação com erro de conflito/validação em português
- **AND** a interface não oferece a ação de inativar para a linha do próprio usuário logado

#### Scenario: Bloqueio de inativação do último administrador do sistema ativo
- **WHEN** existe apenas um usuário com `isSystemAdmin: true` e `isActive: true` e tenta-se inativá-lo
- **THEN** a API rejeita a operação preservando ao menos um administrador do sistema ativo

---

### Requirement: Exclusão permanente de usuário do sistema
O sistema SHALL disponibilizar o endpoint `DELETE /admin/users/:userId` para exclusão total e irreversível de um usuário comum, removendo seu registro, todos os vínculos em `user_organizations` e os registros correspondentes de autenticação social (`ba_user`, `ba_session`, `ba_account` e `ba_verification` associados ao e-mail), preservando o histórico financeiro das organizações e mantendo registros de auditoria com referência de usuário anulada.

#### Scenario: Exclusão total bem-sucedida de usuário comum
- **WHEN** o administrador confirma a exclusão permanente de um usuário com `isSystemAdmin: false`
- **THEN** o usuário e seus vínculos organizacionais são removidos permanentemente em transação atômica
- **AND** os registros de autenticação social vinculados ao mesmo e-mail são removidos na mesma transação
- **AND** os lançamentos financeiros das organizações permanecem íntegros e os registros de auditoria mantêm seu histórico com `userId` nulo
- **AND** o usuário é removido da listagem com notificação de confirmação

#### Scenario: Proteção absoluta contra exclusão de administradores do sistema
- **WHEN** ocorre tentativa de excluir qualquer usuário com `isSystemAdmin: true`
- **THEN** a API MUST rejeitar a requisição (erro `403` ou `409` com mensagem clara em português)
- **AND** a interface do painel administrativo MUST ocultar a ação de exclusão permanente para qualquer usuário com `isSystemAdmin: true`

#### Scenario: Re-cadastro limpo via Google após exclusão total
- **WHEN** um usuário excluído permanentemente realiza login futuro com Google usando o mesmo e-mail
- **THEN** não existem registros residuais de sessão ou conta social que bloqueiem o provisionamento limpo

---

### Requirement: Remoção de organização vinculada ao usuário pelo painel administrativo
O sistema SHALL permitir que o administrador do sistema desassocie uma organização de um usuário diretamente pela tela administrativa de usuários, acionando `DELETE /admin/users/:userId/organizations/:organizationId` após confirmação explícita.

#### Scenario: Desassociação de organização pela tela de usuários
- **WHEN** o administrador aciona a remoção no chip de uma organização vinculada a um usuário e confirma no diálogo de confirmação
- **THEN** o vínculo entre o usuário e a organização é removido
- **AND** o chip da organização desaparece da linha do usuário com notificação de confirmação

---

### Requirement: Bloqueio imediato na próxima requisição após revogação
O sistema SHALL validar o estado atual do usuário e de seu vínculo organizacional no banco de dados a cada requisição autenticada, bloqueando imediatamente usuários excluídos, usuários inativados e tokens vinculados a organizações das quais o usuário foi removido, sem aguardar a expiração do access token JWT.

#### Scenario: Requisição subsequente de usuário inativado ou excluído
- **WHEN** um usuário autenticado com access token ainda válido é inativado ou excluído pelo administrador e realiza uma nova requisição protegida (incluindo `GET /auth/me` e `POST /auth/refresh`)
- **THEN** a API rejeita imediatamente a requisição com status `401 Unauthorized`

#### Scenario: Requisição subsequente após remoção de organização do usuário
- **WHEN** um usuário não administrador autenticado com token escopado para uma organização X tem seu vínculo com X removido pelo administrador e realiza uma requisição protegida no contexto de X
- **THEN** a API rejeita imediatamente a requisição com status `403 Forbidden`
- **AND** o usuário ainda pode consultar `/auth/me`, renovar tokens ou selecionar outra organização ativa à qual permaneça vinculado

#### Scenario: Renovação de token após perda de vínculo organizacional
- **WHEN** um usuário solicita `POST /auth/refresh` com um refresh token cujo `organizationId` não está mais vinculado ou ativo para ele
- **THEN** a API emite novos tokens sem `organizationId` e sem `role`, atualizando `availableOrganizations` com os vínculos válidos restantes

---

### Requirement: Usabilidade e segurança visual na tela administrativa de usuários
A tela administrativa de usuários SHALL seguir diretrizes de interface operacional (clareza, contenção visual, ações inline para vínculos e separação entre ações seguras e destrutivas), oferecendo estados completos de carregamento, vazio, erro e confirmação.

#### Scenario: Separação de ações seguras e destrutivas por linha
- **WHEN** o administrador abre o menu de ações de um usuário comum na tabela
- **THEN** o menu apresenta ações de edição, associação de organização e inativação/reativação separadas visualmente por divisor da ação destrutiva "Excluir permanentemente"
- **AND** a ação "Excluir permanentemente" exige confirmação explícita destacando que a operação é irreversível e sugerindo inativação como alternativa reversível
