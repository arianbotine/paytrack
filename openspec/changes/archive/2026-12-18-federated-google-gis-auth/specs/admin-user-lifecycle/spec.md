# Spec Delta

## MODIFIED Requirements

### Requirement: Exclusão permanente de usuário do sistema
O sistema SHALL disponibilizar o endpoint `DELETE /admin/users/:userId` para exclusão total e irreversível de um usuário comum, removendo seu registro, todos os vínculos em `user_organizations` e todas as identidades federadas vinculadas em `user_identities` (em cascata), preservando o histórico financeiro das organizações e mantendo registros de auditoria com referência de usuário anulada.

#### Scenario: Exclusão total bem-sucedida de usuário comum
- **WHEN** o administrador confirma a exclusão permanente de um usuário com `isSystemAdmin: false`
- **THEN** o usuário, seus vínculos organizacionais e suas identidades federadas em `user_identities` são removidos permanentemente em transação atômica
- **AND** os lançamentos financeiros das organizações permanecem íntegros e os registros de auditoria mantêm seu histórico com `userId` nulo
- **AND** o usuário é removido da listagem com notificação de confirmação

#### Scenario: Proteção absoluta contra exclusão de administradores do sistema
- **WHEN** ocorre tentativa de excluir qualquer usuário com `isSystemAdmin: true`
- **THEN** a API MUST rejeitar a requisição (erro `403` ou `409` com mensagem clara em português)
- **AND** a interface do painel administrativo MUST ocultar a ação de exclusão permanente para qualquer usuário com `isSystemAdmin: true`

#### Scenario: Re-cadastro limpo via Google após exclusão total
- **WHEN** um usuário excluído permanentemente realiza login futuro com Google usando o mesmo e-mail ou identificador externo
- **THEN** não existem registros residuais de identidade federada que bloqueiem o provisionamento limpo de uma nova conta
