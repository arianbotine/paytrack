## ADDED Requirements

### Requirement: Remoção livre de lembretes no Google Calendar para contas únicas e parceladas
O sistema SHALL permitir que qualquer usuário autenticado da organização ativa (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`) remova os lembretes do Google Calendar das parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`) de uma conta única ou parcelada, preservando eventos pagos ou passados e permitindo adicionar lembretes novamente quando quiser.

#### Scenario: Remoção de lembretes futuros em aberto em conta parcelada preserva histórico pago e passado
- **WHEN** um usuário autenticado da organização ativa (incluindo `VIEWER`) solicita a remoção dos lembretes no Google Calendar de uma conta parcelada que possui 1 parcela quitada (`PAID`), 1 parcela vencida em aberto e 2 parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`) com lembretes vinculados para esse usuário
- **THEN** o sistema remove os vínculos locais e exclui de forma best-effort no Google Calendar apenas os 2 eventos das parcelas futuras em aberto, preserva intactos os eventos e vínculos das parcelas quitadas e vencidas, não afeta vínculos de outros membros da organização e retorna a contagem exata de lembretes futuros removidos

#### Scenario: Remoção em conta única futura desvincula evento e libera re-adição imediata
- **WHEN** um usuário remove o lembrete de uma conta única com vencimento hoje ou futuro e em seguida solicita adicionar novamente o lembrete no Google Calendar para a mesma conta (com os mesmos ou novos parâmetros de horário, antecedências e canal)
- **THEN** a remoção exclui o evento futuro e o vínculo local, a conta retorna imediatamente ao estado disponível para adição e a nova adição cria o evento normalmente sem duplicatas

#### Scenario: Remoção é idempotente quando não há lembretes futuros em aberto vinculados
- **WHEN** um usuário solicita a remoção de lembretes de uma conta pertencente à organização ativa que não possui vínculos futuros em aberto para esse usuário
- **THEN** o sistema conclui a operação sem erro retornando contagem `0` de lembretes removidos e sem alterar eventos de outros usuários ou parcelas históricas

#### Scenario: Remoção permanece resiliente quando a conexão exige reconexão ou a API externa falha
- **WHEN** um usuário solicita a remoção dos lembretes de uma conta estando com conexão `REAUTH_REQUIRED`, com vínculo em `FAILED`, ou ocorrendo erro temporário/exclusão manual prévia na Google Calendar API
- **THEN** o sistema conclui integralmente a remoção dos vínculos locais futuros em aberto para esse usuário, tenta a exclusão remota em modo best-effort quando possível e libera a conta no PayTrack sem bloquear o usuário

#### Scenario: Isolamento multi-tenant na remoção de lembretes por conta
- **WHEN** um usuário tenta remover lembretes de uma conta inexistente ou pertencente a outra organização diferente da organização ativa no token
- **THEN** o sistema rejeita a requisição com `404 Not Found` sem remover vínculos nem expor dados de outra organização

#### Scenario: Confirmação clara na interface web desktop e mobile antes de remover
- **WHEN** o usuário aciona **"Remover do Google Calendar"** em uma conta única ou parcelada na interface web (desktop ou mobile web)
- **THEN** a aplicação exibe diálogo de confirmação informando o nome da contraparte, quantos lembretes futuros em aberto serão removidos, que eventos já pagos ou passados permanecem no histórico e que é possível adicionar lembretes novamente quando desejar; ao confirmar, executa a remoção, atualiza imediatamente o indicador da conta e exibe feedback claro em português

## MODIFIED Requirements

### Requirement: Sincronização resiliente do ciclo de vida e isolamento multi-tenant
O sistema SHALL manter os eventos vinculados no Google Calendar sincronizados com alterações subsequentes da conta ou parcela — mesmo quando executadas por outro membro da mesma organização — sem bloquear operações financeiras posteriores (edição, baixa, estorno ou exclusão) quando a comunicação com o Google falhar, registrando o status de sincronização por vínculo (`PENDING`, `SYNCED`, `FAILED`, `REAUTH_REQUIRED`) e respeitando o isolamento multi-tenant por `organizationId`.

#### Scenario: Edição de vencimento, valor ou observações atualiza o evento existente
- **WHEN** qualquer membro autorizado da organização altera a data de vencimento, o valor ou as observações de uma parcela que possui lembrete sincronizado
- **THEN** o sistema atualiza o evento correspondente no Google Calendar do titular do lembrete com os novos dados e mantém o status `SYNCED`

#### Scenario: Baixa parcial atualiza o saldo pendente no evento
- **WHEN** um pagamento parcial altera o status da parcela para `PARTIAL`
- **THEN** o sistema atualiza o título e a descrição do evento no Google Calendar refletindo o valor restante em aberto, preservando os alarmes configurados

#### Scenario: Quitação total marca o evento como pago e remove os alarmes
- **WHEN** uma parcela vinculada a um lembrete atinge o status `PAID` (seja pelo criador da conta ou por outro membro da organização)
- **THEN** o sistema atualiza o evento correspondente no Google Calendar do titular do lembrete prefixando o título com `[PAGO] ` e definindo `reminders: { useDefault: false, overrides: [] }` para manter histórico visual sem disparar alarmes

#### Scenario: Estorno de pagamento reativa evento e alarmes
- **WHEN** um pagamento é excluído e a parcela retorna de `PAID` para `PENDING` ou `PARTIAL`
- **THEN** o sistema atualiza o evento vinculado removendo o prefixo `[PAGO] `, restaurando o saldo pendente e reaplicando os `reminders.overrides` originais do vínculo

#### Scenario: Exclusão de parcela ou conta remove eventos do Google Calendar
- **WHEN** uma parcela ou conta inteira é excluída na organização
- **THEN** o sistema remove os eventos correspondentes no Google Calendar dos titulares vinculados (best-effort) e remove os registros de vínculo no banco

#### Scenario: Adição de novas parcelas herda lembrete quando a conta possui vínculo ativo do usuário
- **WHEN** o titular de lembretes em aberto (`status != PAID`) em uma conta adiciona novas parcelas não vencidas via fluxo de acréscimo de parcelas
- **THEN** o sistema cria automaticamente eventos correspondentes para as novas parcelas não vencidas usando a configuração de lembrete já associada à conta

#### Scenario: Adição de novas parcelas propaga lembrete para todos os seguidores ativos da conta
- **WHEN** novas parcelas são acrescentadas a uma conta existente na qual outros membros da organização também possuem ao menos um vínculo de lembrete em aberto (`status != PAID`)
- **THEN** o sistema cria automaticamente eventos correspondentes apenas para as novas parcelas não vencidas na agenda de cada usuário seguidor ativo, utilizando a configuração de lembrete mais recente associada àquela conta por cada usuário

#### Scenario: Adição de novas parcelas não reativa lembretes para usuário que removeu seus eventos futuros
- **WHEN** um usuário removeu seus lembretes futuros em aberto de uma conta (mantendo apenas eventuais vínculos históricos de parcelas já `PAID`) e novas parcelas são acrescentadas à conta
- **THEN** o sistema não cria novos eventos no Google Calendar para esse usuário automaticamente

#### Scenario: Falha externa no Google em operações posteriores não bloqueia e permite reenvio manual
- **WHEN** a Google Calendar API retorna erro temporário, timeout ou `429` durante a edição, baixa, estorno ou reenvio de uma parcela já criada
- **THEN** a operação financeira no PayTrack é concluída e persistida integralmente, o vínculo afetado é marcado como `FAILED` com registro resumido do erro e o usuário pode acionar o reenvio manual do lembrete diretamente na listagem de parcelas

#### Scenario: Isolamento multi-tenant nos vínculos e reenvio manual
- **WHEN** um usuário solicita reenvio ou consulta de status de lembretes estando autenticado na Organização A
- **THEN** o sistema restringe a operação estritamente aos vínculos cujo `organizationId` corresponde à Organização A e cujo `userId` corresponde ao usuário autenticado, nunca expondo tokens ou eventos de outros usuários ou organizações

### Requirement: Feedback visual de integração com Google Calendar no nível da conta
A interface web de contas SHALL exibir na linha (desktop) e no card (mobile web) o status do Google Calendar do usuário sem exigir expandir parcelas nem depender de hover, mantendo as ações relevantes sempre visíveis no menu `⋮` quando a integração estiver configurada no ambiente, permitindo adicionar e remover lembretes futuros livremente e esclarecendo o motivo quando indisponível ou ao exigir reconexão.

#### Scenario: Conta totalmente integrada exibe indicador visual e evita duplicação
- **WHEN** todas as parcelas futuras em aberto de uma conta já possuem lembrete `SYNCED` para o usuário logado
- **THEN** no desktop a linha exibe indicador discreto com tooltip resumindo as parcelas sincronizadas, no mobile web o card exibe etiqueta compacta legível sem depender de hover, e no menu `⋮` (desktop e mobile web) a interface evita nova adição duplicada oferecendo a ação ativa **"Remover do Google Calendar"** com texto secundário informando quantos lembretes futuros serão removidos

#### Scenario: Conta com novas parcelas futuras sem lembrete indica integração parcial
- **WHEN** uma conta possui ao menos uma parcela futura em aberto sincronizada para o usuário logado e ao menos uma parcela futura em aberto ainda sem lembrete
- **THEN** a linha/card sinaliza integração parcial de forma visível e o menu `⋮` mantém disponíveis tanto a ação **"Sincronizar parcelas restantes"** (com texto secundário resumindo quantas parcelas já estão na agenda e quantas futuras estão elegíveis) quanto a ação **"Remover do Google Calendar"** para remover os lembretes futuros já vinculados

#### Scenario: Conta apenas com histórico pago ou vencido sem futuros removíveis libera adição ou indica inelegibilidade
- **WHEN** uma conta possui vínculos históricos preservados (parcelas `PAID` ou vencidas), mas nenhum lembrete futuro em aberto vinculado para o usuário logado
- **THEN** a interface não oferece **"Remover do Google Calendar"**; se houver parcelas futuras em aberto elegíveis, oferece **"Adicionar ao Google Calendar"** normalmente, e se não houver parcelas futuras elegíveis, mantém o item desabilitado explicando o motivo

#### Scenario: Conta inelegível mantém opção no menu explicando o motivo
- **WHEN** o usuário com Google Calendar ativo abre o menu `⋮` de uma conta sem parcelas futuras em aberto elegíveis e sem lembretes futuros em aberto vinculados (todas quitadas, todas vencidas ou combinação de quitadas e vencidas)
- **THEN** o menu exibe o item **"Adicionar ao Google Calendar"** em estado desabilitado com texto secundário claro em português (ex.: `"Todas as parcelas já estão quitadas"`, `"Apenas parcelas a vencer podem ser adicionadas"` ou resumo combinando quitadas e vencidas), sem depender de hover ou tooltip no desktop ou no mobile web

#### Scenario: Conta com falha ou necessidade de reconexão destaca alerta no nível da conta
- **WHEN** qualquer parcela da conta possui vínculo do usuário logado em status `FAILED` ou `REAUTH_REQUIRED` ou a conexão está em `REAUTH_REQUIRED`
- **THEN** a linha/card exibe indicador visual de alerta quando houver vínculo afetado, o menu `⋮` exibe orientação clara em português (reenviar/sincronizar quando houver falha com parcelas elegíveis ou **"Reconectar Google Calendar"** levando para `/integrations` na mesma aba quando a conexão exigir reconexão) e, havendo lembretes futuros em aberto vinculados, também oferece **"Remover do Google Calendar"** para limpeza

#### Scenario: Usuário `VIEWER` com Google Calendar conectado vê a ação de acompanhar a conta
- **WHEN** um usuário com papel `VIEWER` e Google Calendar ativo visualiza uma conta com parcelas futuras em aberto ainda não integradas ou já integradas em sua agenda
- **THEN** a listagem exibe a ação **"Adicionar ao Google Calendar"** quando elegível e **"Remover do Google Calendar"** quando houver lembretes futuros em aberto vinculados (no desktop e no mobile web), mesmo sem permissões de edição, baixa ou exclusão financeira

#### Scenario: Usuário com Google Calendar desconectado não sofre poluição visual
- **WHEN** um usuário sem conexão ativa no Google Calendar (`DISCONNECTED`, com integração configurada no ambiente) visualiza a listagem de contas
- **THEN** as linhas e cards das contas não exibem badges de erro ou ações quebradas de lembrete, mas o menu `⋮` exibe o item ativo **"Conectar Google Calendar"** com texto secundário orientando a conectar a conta e navegando para `/integrations`

#### Scenario: Série recorrente cancelada ou sem conexão ativa mantém isonomia no menu de ações
- **WHEN** a integração do Google Calendar está configurada no ambiente e o usuário abre o menu `⋮` de uma série recorrente `CANCELLED` (sem inscrição ativa) ou estando com conexão `DISCONNECTED` ou `REAUTH_REQUIRED`
- **THEN** o menu da série mantém o item do Google Calendar visível em português: desabilitado com explicação `"Séries canceladas não aceitam novos lembretes"` para séries canceladas, ou como ação ativa **"Conectar Google Calendar"** / **"Reconectar Google Calendar"** navegando para `/integrations` quando a conexão não estiver ativa

#### Scenario: Integração desabilitada no ambiente omite completamente opções do Google Calendar
- **WHEN** a integração do Google Calendar não está configurada no ambiente (`configured: false`)
- **THEN** as listagens, badges e menus `⋮` de contas e séries recorrentes não exibem nenhum item ou indicador relacionado ao Google Calendar
