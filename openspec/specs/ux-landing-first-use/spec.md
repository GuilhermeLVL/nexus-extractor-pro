# ux-landing-first-use Specification

## Purpose
TBD - created by archiving change ux-phase5-landing-first-use. Update Purpose after archive.
## Requirements
### Requirement: Topo que diz o que o app faz e leva a instalar
A landing SHALL abrir com um título que descreve o que o app faz em linguagem simples. O único botão principal do topo SHALL ser "Instalar" e SHALL levar à seção de instalação. A landing SHALL NOT prometer capacidades forenses ou periciais que o produto não entrega.

#### Scenario: Primeira visita
- **WHEN** a pessoa abre a landing
- **THEN** o título SHALL mencionar encontrar, baixar e descobrir a origem de imagens e vídeos
- **AND** o botão "Instalar" SHALL rolar até a seção de instalação

### Requirement: Instalação em quatro passos logo após o topo
A seção de instalação SHALL vir logo depois do topo e SHALL listar quatro passos numerados: baixar o arquivo, abrir `chrome://extensions`, ligar o Modo do desenvolvedor e carregar sem compactação. A seção SHALL avisar que as abas já abertas precisam ser recarregadas e que a extensão funciona somente no computador.

#### Scenario: Visita pelo celular
- **WHEN** a landing é aberta numa tela com menos de 640 px de largura
- **THEN** o aviso "Somente no computador" SHALL aparecer antes dos passos

### Requirement: Conteúdo sem repetição e navegação sem links quebrados
A landing SHALL apresentar as tarefas do app (Baixar, Descobrir origem e Investigar a página) numa única seção, sem outras seções que repitam a mesma mensagem. Todo link interno SHALL apontar para um elemento existente, e a landing SHALL NOT usar classes CSS inexistentes.

#### Scenario: Âncoras do menu
- **WHEN** cada link interno do menu e do rodapé é verificado
- **THEN** o `id` de destino SHALL existir na página

### Requirement: Boas-vindas no primeiro uso
Ao ser instalada, a extensão SHALL abrir uma única vez a página de boas-vindas. Essa página SHALL ensinar em três passos a fixar o ícone, abrir o painel (Alt+X ou pelo ícone) e usar o botão sobre as mídias. Ela SHALL oferecer a ação "Recarregar abas abertas" e SHALL seguir o tema escolhido. Atualizações da extensão SHALL NOT abrir a página de novo.

#### Scenario: Instalação nova
- **WHEN** a extensão é instalada pela primeira vez
- **THEN** uma aba com a página de boas-vindas SHALL abrir

#### Scenario: Atualização
- **WHEN** a extensão é atualizada ou recarregada
- **THEN** nenhuma aba de boas-vindas SHALL abrir

