# web-self-registration Specification

## Purpose

Definir o contrato comportamental do cadastro próprio de usuários na aplicação web do PayTrack, permitindo que qualquer pessoa com acesso ao link da aplicação crie sua própria conta (via e-mail/senha ou Google OAuth) e acesse inicialmente o sistema sem organizações vinculadas, pronta para ingressar em uma organização por código de acesso.

## ADDED Requirements

### Requirement: Cadastro próprio de conta com e-mail e senha na aplicação web
O sistema SHALL disponibilizar `POST /auth/register` e a página web `/register` (acessível em `/login`) para criação de conta com nome, e-mail único normalizado e senha. Contas criadas SHALL iniciar ativas (`isActive: true`), comuns (`isSystemAdmin: false`) e sem organizações (`availableOrganizations: []`), retornando sessão autenticada imediatamente.

#### Scenario: Cadastro bem-sucedido com e-mail e senha
- **WHEN** um visitante preenche nome, e-mail inédito, senha válida e confirmação coincidente em `/register` e confirma o cadastro
- **THEN** o sistema cria o usuário ativo sem organizações vinculadas e sem permissão de administrador do sistema
- **AND** a API retorna `accessToken`, define o cookie de `refreshToken` e informa `availableOrganizations: []`
- **AND** a aplicação web autentica o usuário imediatamente e redireciona para `/select-organization`

#### Scenario: Tentativa de cadastro com e-mail já utilizado
- **WHEN** um visitante tenta cadastrar uma conta com um e-mail já registrado (independentemente de maiúsculas/minúsculas ou espaços laterais)
- **THEN** a API rejeita a requisição com status `409 Conflict` e mensagem clara em português informando que o e-mail já está em uso
- **AND** nenhum registro duplicado é criado

#### Scenario: Validação de campos obrigatórios e confirmação de senha
- **WHEN** o visitante submete o formulário de cadastro com nome vazio, e-mail inválido, senha abaixo do mínimo exigido ou confirmação divergente
- **THEN** o formulário exibe mensagens de erro em português junto aos campos correspondentes sem enviar dados inválidos à API

#### Scenario: Proteção contra abuso no cadastro público
- **WHEN** um mesmo cliente excede o limite configurado de requisições em `POST /auth/register` dentro da janela de controle
- **THEN** a API rejeita as requisições excedentes com status `429 Too Many Requests` e mensagem em português

---

### Requirement: Provisionamento automático de conta no login social com Google
O sistema SHALL provisionar automaticamente uma conta de usuário ativa, comum (`isSystemAdmin: false`), sem senha local e sem organizações vinculadas quando um visitante concluir autenticação OAuth válida com Google usando um e-mail ainda não cadastrado no PayTrack. O sistema MUST continuar bloqueando usuários já existentes que estejam inativados (`isActive: false`).

#### Scenario: Primeiro acesso com Google de usuário inédito
- **WHEN** um visitante conclui o fluxo de login com Google na aplicação web usando um e-mail ainda inexistente no sistema
- **THEN** o sistema cria automaticamente a conta ativa com o nome fornecido pelo Google (ou derivado do e-mail caso ausente) e sem organizações vinculadas
- **AND** a aplicação autentica o usuário e o redireciona para `/select-organization`

#### Scenario: Bloqueio preservado para usuário inativado via Google
- **WHEN** um usuário previamente existente com `isActive: false` tenta autenticar via Google
- **THEN** a API rejeita o acesso com status `401 Unauthorized` sem reativar a conta

---

### Requirement: Experiência de primeiro acesso sem organização na aplicação web
Quando um usuário comum autenticado acessa `/select-organization` sem organizações, a aplicação web SHALL exibir onboarding acionável com saudação personalizada, campo dedicado para o código amigável de 6 caracteres e opção de logout. Este fluxo SHALL aplicar-se exclusivamente à aplicação web, sem alterar o mobile ou seu BFF.

#### Scenario: Primeiro acesso de usuário recém-cadastrado sem organizações
- **WHEN** um usuário comum autenticado sem organizações chega em `/select-organization`
- **THEN** a página exibe saudação com seu nome, instrução clara para inserir o código de acesso fornecido pela organização e o formulário focado para resgate do código
- **AND** a página não exibe bloqueio sem saída que impeça o usuário de prosseguir com um código válido

#### Scenario: Usuário já vinculado a organizações deseja ingressar em nova organização
- **WHEN** um usuário comum autenticado que já possui uma ou mais organizações acessa `/select-organization`
- **THEN** a página mantém a lista de organizações disponíveis para seleção
- **AND** oferece uma ação secundária para informar um código de acesso e ingressar em uma nova organização
