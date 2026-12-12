# Spec Delta

## ADDED Requirements

### Requirement: Compatibilidade nativa com dependências ESM puras e metadados de injeção
O runtime de testes E2E do backend SHALL executar a suíte diretamente sobre o runtime Node.js alvo (Active LTS) carregando dependências ESM puras do framework e preservando metadados de decorators de injeção de dependência, sem exigir flags experimentais do Node.js nem migração do código de produção para ESM.

#### Scenario: Execução da suíte E2E contra pacotes ESM puros do framework
- **WHEN** `npm run test:e2e` é executado no pacote `backend` sob Node.js 26 LTS com os pacotes ESM puros do framework instalados
- **THEN** o runtime inicializa os módulos da aplicação com injeção de dependências funcional e executa a suíte sem erros de carregamento ESM nem flags experimentais de VM no processo Node

#### Scenario: Preservação do isolamento de autenticação social nos testes E2E
- **WHEN** um teste E2E inicializa o módulo principal da aplicação sem credenciais reais de provedor OAuth externo
- **THEN** a resolução de módulos do runtime substitui a configuração de autenticação social pelo dublê de teste isolado e mantém os endpoints protegidos operacionais

## MODIFIED Requirements

### Requirement: Higiene da infraestrutura de testes sem código morto
A infraestrutura de testes E2E e os utilitários de banco voltados a testes SHALL permanecer livres de código morto, caminhos legados obsoletos, arquivos de configuração de runners substituídos e arquivos de exemplo desatualizados, mantendo apenas os helpers e configurações efetivamente utilizados pela suíte.

#### Scenario: Ausência de utilitários legados ou sem referência
- **WHEN** a migração do runtime de testes é concluída
- **THEN** o mecanismo legado de clonagem manual de schema, utilitários de teste sem referência no projeto, configurações de runners de teste substituídos e métodos de limpeza de banco não utilizados são removidos completamente sem quebrar a compilação ou os testes
