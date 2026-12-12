# Spec Delta

## ADDED Requirements

### Requirement: Resiliência do pool de conexões em infraestrutura de baixa memória e scale-to-zero
A camada de acesso a dados SHALL operar com um pool de conexões compartilhado de tamanho limitado e configurável, liberando conexões ociosas em janela curta, tolerando latência de reativação do banco após suspensão por inatividade, tratando erros de conexões ociosas sem derrubar o processo e encerrando o pool no desligamento da aplicação.

#### Scenario: Suspensão do banco remoto por inatividade enquanto a aplicação permanece ativa
- **WHEN** o banco de dados remoto suspende conexões ociosas após inatividade enquanto o servidor de aplicação continua em execução
- **THEN** eventuais encerramentos ou erros de socket em conexões ociosas são registrados em log sem derrubar o processo da aplicação
- **AND** a requisição seguinte obtém uma nova conexão válida de forma transparente

#### Scenario: Liberação proativa de conexões ociosas para permitir auto-suspend
- **WHEN** a aplicação permanece sem tráfego de banco além da janela configurada de ociosidade do pool
- **THEN** as conexões ociosas são fechadas proativamente pelo pool
- **AND** o banco de dados pode suspender por inatividade sem conexões mantidas artificialmente abertas

#### Scenario: Reativação simultânea da aplicação e do banco após inatividade
- **WHEN** a primeira requisição chega enquanto o banco de dados está suspenso (scale-to-zero)
- **THEN** a tentativa de aquisição de conexão aguarda dentro do tempo limite configurado para absorver a reativação do banco antes de falhar por timeout

#### Scenario: Encerramento gracioso da aplicação
- **WHEN** a aplicação recebe sinal de encerramento
- **THEN** o cliente de banco e o pool de conexões compartilhado são encerrados de forma ordenada sem deixar conexões abertas pendentes

## MODIFIED Requirements

### Requirement: Encapsulamento de tradução de erros de persistência
Os repositories SHALL encapsular o tratamento de erros específicos do banco de dados e do ORM, convertendo violações conhecidas (como unicidade ou registro ausente) em exceções de domínio ou HTTP em português sem expor tipos internos do ORM às services, independentemente do formato de metadados retornado pelo driver de conexão.

#### Scenario: Violação de restrição de unicidade em operação de escrita
- **WHEN** uma criação ou atualização viola uma restrição única no banco de dados (por exemplo, CNPJ duplicado em organização, e-mail duplicado em usuário ou nome duplicado em categoria/tag), seja com campos reportados no metadado padrão do ORM ou no metadado encapsulado do adaptador de driver
- **THEN** a camada de persistência identifica os campos violados e lança a exceção de conflito específica adequada em português
- **AND** a service chamadora não precisa inspecionar códigos ou classes de erro do ORM

### Requirement: Centralização da conexão de banco no fluxo de autenticação social
A integração de autenticação social do backend SHALL reutilizar a camada de infraestrutura de banco de dados e o mesmo pool de conexões compartilhado da aplicação para persistência e sincronização de usuários, sem instanciar conexões ou pools avulsos dentro de `modules/auth/`.

#### Scenario: Primeiro login social cria usuário sincronizado na aplicação
- **WHEN** um novo usuário conclui autenticação social e o hook de criação sincroniza o registro na tabela de usuários da aplicação
- **THEN** a verificação e criação do usuário reutilizam a infraestrutura centralizada de dados e o pool de conexões compartilhado da aplicação, sem criar instância ou pool independente no módulo de autenticação
- **AND** as tabelas técnicas gerenciadas pelo adaptador de autenticação social permanecem íntegras
