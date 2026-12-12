# backend-e2e-runtime Specification

## Purpose

Define o ciclo de vida independente, efêmero, sequencial, livre de código morto e isolado por contexto para execução da suíte de testes E2E do backend, garantindo aderência e cobertura dos fluxos atuais da API sem depender de infraestrutura externa previamente iniciada.

## Requirements

### Requirement: Provisionamento efêmero da infraestrutura de banco de dados
O runtime E2E do backend SHALL provisionar automaticamente uma instância efêmera de banco de dados PostgreSQL compatível ao iniciar a execução de `npm run test:e2e`, sem exigir banco local previamente iniciado nem conflitar com portas de desenvolvimento, e SHALL encerrar e remover essa instância ao término ou interrupção da execução.

#### Scenario: Execução independente com banco de desenvolvimento desligado
- **WHEN** `npm run test:e2e` é executado no pacote `backend` sem nenhum container de banco de dados de desenvolvimento em execução
- **THEN** o runtime inicia automaticamente uma instância efêmera de PostgreSQL em porta livre, executa os testes solicitados e remove a instância efêmera ao finalizar

#### Scenario: Execução paralela ao ambiente local de desenvolvimento sem conflito
- **WHEN** o banco de desenvolvimento local já está em execução na porta padrão e `npm run test:e2e` é executado
- **THEN** o runtime provisiona a instância efêmera em uma porta distinta sem alterar, conectar ou gravar dados no banco de desenvolvimento

#### Scenario: Limpeza garantida em caso de falha de testes ou interrupção
- **WHEN** um teste E2E falha ou a execução é interrompida antes do término normal
- **THEN** a instância efêmera provisionada é encerrada e removida sem deixar containers ou dados residuais no banco de desenvolvimento

### Requirement: Aplicação das migrações versionadas do banco de dados
O runtime E2E SHALL inicializar a estrutura de banco de dados exclusivamente a partir das migrações versionadas do projeto, preservando integralmente tabelas, tipos enumerados, valores padrão, índices e chaves estrangeiras.

#### Scenario: Estrutura fiel às migrações versionadas
- **WHEN** o runtime prepara o banco de dados para uma execução E2E
- **THEN** todas as migrações versionadas são aplicadas com sucesso e todas as restrições, índices e valores padrão de colunas (incluindo colunas enumeradas) permanecem preservados em cada contexto de teste

#### Scenario: Falha explícita quando uma migração é inválida
- **WHEN** existe uma migração versionada com erro de aplicação ao iniciar `npm run test:e2e`
- **THEN** a inicialização falha imediatamente com erro diagnóstico antes de executar os testes e a instância efêmera é removida

### Requirement: Isolamento completo de dados por contexto de teste
Cada contexto de teste E2E SHALL receber um banco de dados próprio e limpo derivado do estado migrado, e esse banco SHALL ser descartado ao encerrar o contexto para impedir qualquer vazamento de estado entre contextos.

#### Scenario: Isolamento entre contextos distintos
- **WHEN** o contexto A cria organizações, usuários e registros financeiros e, em seguida, o contexto B é iniciado na mesma execução
- **THEN** o contexto B observa um banco de dados vazio (sem registros do contexto A) e possui estado em memória independente

#### Scenario: Descarte do banco ao encerrar o contexto
- **WHEN** um contexto de teste finaliza seu teardown, mesmo após falhas de asserção dentro do contexto
- **THEN** o banco de dados exclusivo daquele contexto é removido e as conexões associadas são encerradas

### Requirement: Execução sequencial sem concorrência entre contextos
A execução de `npm run test:e2e` SHALL rodar os contextos de teste de forma estritamente sequencial, evitando condições de corrida em recursos compartilhados do processo ou do servidor de banco efêmero.

#### Scenario: Execução completa da suíte em ordem sequencial
- **WHEN** `npm run test:e2e` é executado para toda a suíte ou para um subconjunto filtrado de arquivos
- **THEN** apenas um contexto de teste executa por vez do início ao fim antes que o próximo contexto seja inicializado

### Requirement: Ambiente de teste autocontido e isolado de configurações locais
O runtime E2E SHALL operar com configuração de ambiente própria e determinística, forçando modo de teste e impedindo que arquivos `.env` locais ou variáveis de desenvolvimento do shell vazem ou causem falhas na suíte — inclusive durante o carregamento da configuração de migrações do ORM, a geração do cliente de banco e o bootstrap da aplicação.

#### Scenario: Execução em clone limpo sem arquivo `.env`
- **WHEN** `npm run test:e2e` é executado sem `backend/.env` presente e sem `DATABASE_URL` ou segredos JWT exportados no shell
- **THEN** o runtime aplica valores determinísticos de teste, garante que o cliente do ORM esteja gerado no diretório configurado antes de iniciar os testes e conclui a suíte sem erros de configuração ausente

#### Scenario: Proteção contra variáveis de desenvolvimento no ambiente local
- **WHEN** `backend/.env` existe ou o shell possui `NODE_ENV=development` e `DATABASE_URL` apontando para o banco de desenvolvimento
- **THEN** o runtime força o modo de teste, ignora o `.env` local de desenvolvimento tanto no bootstrap da aplicação quanto na configuração de CLI de migrações e direciona todas as operações de banco exclusivamente para a instância efêmera

### Requirement: Suporte opcional a banco de dados externo explícito
O runtime E2E SHALL permitir o uso de uma instância PostgreSQL externa previamente provisionada somente quando o operador informar explicitamente uma variável de ambiente dedicada para esse fim, mantendo o isolamento por contexto sem destruir o servidor externo.

#### Scenario: Execução com instância externa configurada explicitamente
- **WHEN** a variável de ambiente dedicada para banco externo de E2E está definida ao executar `npm run test:e2e`
- **THEN** o runtime não sobe um container novo, cria e limpa apenas o banco template e os bancos isolados por contexto nessa instância e encerra sem parar o servidor externo

### Requirement: Higiene da infraestrutura de testes sem código morto
A infraestrutura de testes E2E e os utilitários de banco voltados a testes SHALL permanecer livres de código morto, caminhos legados obsoletos, arquivos de configuração de runners substituídos e arquivos de exemplo desatualizados, mantendo apenas os helpers e configurações efetivamente utilizados pela suíte.

#### Scenario: Ausência de utilitários legados ou sem referência
- **WHEN** a migração do runtime de testes é concluída
- **THEN** o mecanismo legado de clonagem manual de schema, utilitários de teste sem referência no projeto, configurações de runners de teste substituídos e métodos de limpeza de banco não utilizados são removidos completamente sem quebrar a compilação ou os testes

### Requirement: Integridade da suíte e cobertura dos fluxos atuais da API
A suíte E2E do backend SHALL refletir fielmente os contratos atuais da API, mantendo todos os testes existentes aprovados contra o schema migrado real e cobrindo os fluxos de negócio recentes ou anteriormente descobertos sem depender de serviços externos além do banco efêmero.

#### Scenario: Todos os cenários existentes aprovados contra o schema migrado real
- **WHEN** a suíte completa `npm run test:e2e` é executada sobre a instância efêmera migrada
- **THEN** todos os arquivos de teste existentes passam integralmente, com eventuais divergências antigas reconciliadas frente ao comportamento real da API sem enfraquecer validações de negócio ou de isolamento multi-tenant

#### Scenario: Cobertura E2E de fluxos descobertos e recentes da API
- **WHEN** a suíte completa `npm run test:e2e` é executada
- **THEN** os endpoints de configurações globais de sistema (`system-settings`), relatórios de itens de parcela (`reports/installment-items`) e consulta/estorno individual de pagamentos (`payments/:id`) são validados ponta a ponta quanto a autenticação, autorização, isolamento por organização e persistência

#### Scenario: Execução seletiva de um único arquivo de teste
- **WHEN** o desenvolvedor executa `npm run test:e2e -- <filtro-de-arquivo>` sem infraestrutura prévia ativa
- **THEN** o runtime provisiona a instância efêmera, executa apenas os testes filtrados com contexto isolado e remove a instância efêmera ao final

### Requirement: Compatibilidade nativa com dependências ESM puras e metadados de injeção
O runtime de testes E2E do backend SHALL executar a suíte diretamente sobre o runtime Node.js alvo (Active LTS) carregando dependências ESM puras do framework e preservando metadados de decorators de injeção de dependência, sem exigir flags experimentais do Node.js nem migração do código de produção para ESM.

#### Scenario: Execução da suíte E2E contra pacotes ESM puros do framework
- **WHEN** `npm run test:e2e` é executado no pacote `backend` sob Node.js 26 LTS com os pacotes ESM puros do framework instalados
- **THEN** o runtime inicializa os módulos da aplicação com injeção de dependências funcional e executa a suíte sem erros de carregamento ESM nem flags experimentais de VM no processo Node

#### Scenario: Preservação do isolamento de autenticação social nos testes E2E
- **WHEN** um teste E2E inicializa o módulo principal da aplicação sem credenciais reais de provedor OAuth externo
- **THEN** a resolução de módulos do runtime substitui a configuração de autenticação social pelo dublê de teste isolado e mantém os endpoints protegidos operacionais
