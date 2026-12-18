# frontend-e2e-runtime Specification

## Purpose

Define o ciclo de vida, o isolamento de infraestrutura efêmera, a arquitetura híbrida de execução (`full-stack` e `mocked`), a promoção gradual de testes mockados para API real e as convenções de seletores e artefatos da suíte E2E do frontend.

## Requirements

### Requirement: Execução híbrida em dois projetos independentes
A suíte E2E do frontend SHALL disponibilizar dois projetos de execução independentes — `full-stack` (frontend integrado à API real e banco PostgreSQL efêmero) e `mocked` (somente frontend com respostas HTTP interceptadas) — permitindo executar cada projeto isoladamente ou ambos em conjunto.

#### Scenario: Execução isolada do projeto mocked sem Docker ou backend
- **WHEN** o operador executa apenas o projeto `mocked` (`npm run test:e2e:mocked`) sem banco de dados nem backend em execução
- **THEN** o runtime inicia somente o servidor frontend em porta dedicada, intercepta as chamadas de API necessárias (incluindo `/api/health`) e conclui a suíte mockada sem exigir Docker

#### Scenario: Execução isolada do projeto full-stack sem interferir no ambiente de desenvolvimento
- **WHEN** o operador executa o projeto `full-stack` (`npm run test:e2e:full`) enquanto o banco de dados, backend ou frontend de desenvolvimento estão ativos nas portas padrão
- **THEN** o runtime provisiona uma instância efêmera de PostgreSQL, inicializa o backend e o frontend em portas dedicadas de teste, executa os testes contra dados reais e encerra os processos e o container efêmero ao finalizar sem alterar o banco de desenvolvimento

#### Scenario: Execução completa da suíte híbrida
- **WHEN** o operador executa o comando principal de E2E (`npm run test:e2e`)
- **THEN** ambos os projetos (`mocked` e `full-stack`) são executados e reportam seus resultados de forma consolidada

### Requirement: Provisionamento efêmero e determinístico do ambiente full-stack
O runtime do projeto `full-stack` SHALL inicializar o banco de dados exclusivamente a partir das migrações versionadas do projeto, aplicar massa mínima determinística para autenticação e multi-tenancy, e garantir limpeza completa da infraestrutura efêmera em caso de sucesso, falha ou interrupção.

#### Scenario: Inicialização limpa em ambiente sem banco prévio
- **WHEN** o projeto `full-stack` é iniciado sem container PostgreSQL de desenvolvimento rodando
- **THEN** uma instância efêmera de PostgreSQL é criada automaticamente, todas as migrações versionadas são aplicadas e o seed mínimo de teste é carregado antes da execução dos specs

#### Scenario: Suporte opcional a instância PostgreSQL externa dedicada
- **WHEN** a variável de ambiente dedicada para banco externo de E2E é informada explicitamente
- **THEN** o runtime utiliza um banco isolado nessa instância sem subir novo container e remove apenas o banco temporário criado ao encerrar

#### Scenario: Teardown garantido em falhas ou interrupções
- **WHEN** um teste falha ou a execução é interrompida por sinal de encerramento
- **THEN** os processos de frontend e backend de teste e o container efêmero de banco de dados são finalizados sem deixar portas ocupadas ou containers órfãos

### Requirement: Isolamento de dados e sessões entre specs full-stack
Os testes do projeto `full-stack` SHALL manter independência de estado entre arquivos de especificação para que a ordem de execução ou falhas em um fluxo não causem falhas em cascata nos demais.

#### Scenario: Independência entre criação e alteração de registros financeiros
- **WHEN** um spec cria, edita ou exclui contas e pagamentos no projeto `full-stack`
- **THEN** os demais specs operam sobre seus próprios registros isolados (criados via API de setup ou em escopo próprio) sem sofrer interferência de dados residuais

#### Scenario: Reutilização segura de estado autenticado
- **WHEN** specs autenticados iniciam no projeto `full-stack`
- **THEN** a autenticação é preparada de forma determinística (incluindo `localStorage` e cookies de sessão) sem repetir o preenchimento manual do formulário de login em todos os testes, exceto nos specs dedicados ao fluxo de autenticação

### Requirement: Caminho de promoção de testes mocked para full-stack
A estrutura de fixtures, helpers e Page Objects SHALL desacoplar a origem dos dados (interceptação HTTP vs API real) das interações e asserções de interface, permitindo promover um spec de `mocked` para `full-stack` sem reescrever a lógica do teste.

#### Scenario: Promoção de um spec secundário para API real
- **WHEN** um spec inicialmente mantido no projeto `mocked` é promovido para o projeto `full-stack`
- **THEN** as interações de página e asserções de UI permanecem reutilizáveis por meio dos mesmos Page Objects e seletores, exigindo apenas a substituição dos stubs HTTP pelo setup de dados via API real

### Requirement: Convenção resiliente de seletores e navegador padrão
A suíte E2E SHALL priorizar seletores semânticos voltados ao usuário (`getByRole`, `getByLabel` e texto de domínio) e utilizar atributos `data-testid` apenas em pontos ambíguos de componentes de interface, executando por padrão em navegador Chromium desktop com artefatos de diagnóstico em falhas.

#### Scenario: Resiliência a refatorações de layout e estilo
- **WHEN** estilos, containers ou hierarquia visual interna de componentes são refatorados preservando semântica acessível e `data-testid` contratuais
- **THEN** os seletores dos testes continuam resolvendo os elementos esperados sem exigir ajustes massivos na suíte

#### Scenario: Diagnóstico automático em falhas
- **WHEN** um teste E2E falha durante a execução
- **THEN** o runner captura trace, screenshot e relatório HTML em diretórios ignorados pelo controle de versão para permitir investigação da causa raiz

### Requirement: Isolamento de dependências do runtime E2E em relação ao build de produção
As dependências exclusivas do runtime E2E do frontend SHALL ser isoladas em `frontend/e2e/package.json` para não serem instaladas nem empacotadas no build cache de produção, preservando a execução dos comandos `npm run test:e2e*` a partir de `frontend/`.

#### Scenario: Instalação de produção sem dependências de E2E
- **WHEN** `npm install` ou `npm ci` é executado em `frontend/` (como no deploy do Vercel)
- **THEN** `@playwright/test`, `@testcontainers/postgresql` e `pg` não são instalados em `frontend/node_modules`, eliminando os warnings de `install-scripts` de `ssh2`, `cpu-features` e `protobufjs`

#### Scenario: Instalação explícita e execução da suíte E2E em desenvolvimento ou CI
- **WHEN** o operador instala as dependências E2E via `npm run test:e2e:install` (ou `npm --prefix e2e ci`) em `frontend/` e executa `npm run test:e2e:mocked`, `npm run test:e2e:full` ou `npm run test:e2e`
- **THEN** o runner Playwright executa normalmente a partir de `frontend/` preservando os projetos `mocked` e `full-stack` e todos os artefatos de diagnóstico
