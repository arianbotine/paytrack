# mobile-account-payment-flows Specification

## Purpose

Define o comportamento mobile web dos fluxos de criação e edição de contas (a pagar e a receber) e de registro rápido de pagamentos e recebimentos, assegurando digitação monetária confiável em centavos, controles operáveis por toque e redução de fricção na confirmação.

## Requirements

### Requirement: Digitação monetária em centavos sem conflitos de foco e com erro visível

O campo monetário (`CurrencyField`) SHALL preservar a digitação em centavos estilo aplicativo bancário de forma totalmente controlada (sem mutações imperativas que desalinharem o cursor em teclados virtuais), e o formulário de conta SHALL exibir a mensagem de erro de validação do campo de valor sempre que houver erro.

#### Scenario: Digitação e edição de valor monetário em teclado mobile
- **WHEN** o usuário foca o campo monetário em um navegador mobile e digita ou apaga dígitos
- **THEN** o valor é formatado corretamente em reais com duas casas decimais sem salto de cursor ou divergência entre o valor exibido e o estado do formulário

#### Scenario: Submissão do formulário de conta com valor inválido ou zerado
- **WHEN** o usuário tenta criar uma conta sem informar valor positivo
- **THEN** o campo de valor exibe estado de erro e mostra a mensagem de validação correspondente em português abaixo do campo

### Requirement: Busca de credor/devedor com orientação explícita

O seletor de Credor/Devedor na criação de conta SHALL manter a exibição de opções somente após o início da digitação, mas SHALL comunicar explicitamente essa expectativa no campo antes da digitação para evitar percepção de lista vazia ou quebrada.

#### Scenario: Toque no campo de Credor ou Devedor antes de digitar
- **WHEN** o usuário foca o campo de Credor ou Devedor em viewport mobile sem ter digitado texto
- **THEN** o campo apresenta placeholder explícito orientando a digitar para buscar e o estado de opções orienta o início da busca

### Requirement: Ações auxiliares e prévia de parcelamento acessíveis por toque

Na criação e edição de contas em viewport mobile, ações auxiliares (alternar valor total/por parcela, copiar valor da última conta, copiar tags da última conta e criar nova tag) SHALL possuir área tátil mínima de `44px` e rótulo ou indicação visível sem depender de hover/Tooltip, e a prévia de parcelas SHALL rolar no fluxo principal do diálogo sem criar contêiner interno com scroll preso.

#### Scenario: Uso de atalhos auxiliares em dispositivo touch
- **WHEN** o usuário interage com os controles de copiar valor/tags ou alternar modo total/parcela em viewport mobile
- **THEN** cada controle apresenta significado compreensível sem hover e área tátil de pelo menos `44px`

#### Scenario: Visualização de prévia com mais de 6 parcelas no mobile
- **WHEN** o usuário ativa o parcelamento com mais de 6 parcelas em viewport mobile
- **THEN** a prévia das parcelas integra-se à rolagem do diálogo sem prender o gesto vertical em uma caixa interna de altura fixa

### Requirement: Pagamento imediato na criação com seleção assistida

Ao expandir a seção opcional de pagamento imediato durante a criação de uma conta à vista (1 parcela), o sistema SHALL selecionar automaticamente a parcela única e habilitar os campos de pagamento sem exigir um toque extra obrigatório, evitando que o botão de criar fique silenciosamente desabilitado.

#### Scenario: Expansão do pagamento imediato em conta de parcela única
- **WHEN** o usuário expande `"Registrar Pagamento Agora?"` (ou `"Registrar Recebimento Agora?"`) em uma conta com 1 parcela
- **THEN** a parcela `1/1` é selecionada automaticamente, os campos de data e método ficam imediatamente editáveis e o botão de criação permanece habilitado assim que o método for informado

### Requirement: Registro rápido de pagamento otimizado para confirmação mobile

O diálogo de registro rápido de pagamento/recebimento SHALL abrir no mobile sem acionar `autoFocus` no campo de valor, SHALL exibir resumo compacto da parcela sem repetir o nome da entidade, SHALL explicar o método autopreenchido com texto auxiliar inline (em vez de ícone de alerta com tooltip hover-only) e SHALL oferecer seleção rápida para métodos mais frequentes.

#### Scenario: Abertura do registro rápido para quitação total no mobile
- **WHEN** o usuário toca em `"Pagar"` ou `"Receber"` em uma parcela no mobile
- **THEN** o diálogo abre com o resumo compacto e os campos visíveis sem o teclado virtual cobrir a tela automaticamente, permitindo confirmar a quitação total em um toque

#### Scenario: Exibição de método de pagamento autopreenchido
- **WHEN** o sistema preenche automaticamente a forma de pagamento com base no último pagamento da conta
- **THEN** uma indicação textual discreta inline informa que o método foi sugerido do último registro e pode ser alterado, sem utilizar ícone de erro ou depender de tooltip

### Requirement: Cobertura E2E Playwright dos fluxos mobile de conta e pagamento rápido

A suíte Playwright existente no projeto `mocked` (`frontend/e2e/specs/mocked/`) SHALL conter cenários automatizados em viewport mobile validando `AccountFormDialog`, `CurrencyField`, `InlinePaymentForm` e `QuickPaymentDialog`.

#### Scenario: Validação E2E da criação de conta e pagamento imediato no mobile
- **WHEN** o teste Playwright em viewport mobile abre `"Nova Conta"` em `/payables`, valida erro ao submeter valor zerado, digita valor em centavos no `CurrencyField`, busca um credor com o placeholder explícito, verifica os botões auxiliares rotulados (`>= 44px`) e expande `"Registrar Pagamento Agora?"` em conta à vista
- **THEN** a mensagem de erro de valor é exibida quando inválido, o valor formatado acompanha a digitação em centavos, o botão fechar `X` e o rodapé de ações permanecem visíveis com área tátil `>= 44px`, e a parcela `1/1` é selecionada automaticamente habilitando os campos de pagamento imediato

#### Scenario: Validação E2E do registro rápido de pagamento no mobile
- **WHEN** o teste Playwright em viewport mobile abre o `QuickPaymentDialog` de uma parcela com histórico prévio de pagamento
- **THEN** o campo de valor não recebe `autoFocus` automaticamente na abertura, o texto auxiliar inline informa o método autopreenchido (sem depender de tooltip) e clicar em um chip rápido de método atualiza a seleção sincronizada com o `Select`
