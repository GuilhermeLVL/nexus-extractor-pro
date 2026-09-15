# ux-task-navigation Specification

## Purpose
TBD - created by archiving change ux-phase3-task-navigation. Update Purpose after archive.
## Requirements
### Requirement: Painel com uma barra e ações visíveis no card
O painel Nexus SHALL ter uma única barra de cabeçalho com um único botão Fechar. Cada card de mídia SHALL ter uma caixa de seleção sempre visível e acessível por teclado, e SHALL oferecer as ações Baixar, Descobrir origem e Detalhes visíveis quando o card recebe foco ou o mouse. O clique no card SHALL abrir a mídia em tela cheia. O rodapé de ações SHALL NOT cobrir cards nem controles.

#### Scenario: Baixar uma imagem específica
- **WHEN** o usuário passa o mouse ou foca um card de imagem e aciona "Baixar"
- **THEN** o download dessa mídia SHALL começar sem exigir seleção prévia nem abrir outra tela

#### Scenario: Última linha de cards
- **WHEN** a grade tem mais cards do que cabem na tela e o usuário rola até o fim
- **THEN** a última linha de cards SHALL ficar totalmente visível acima do rodapé

### Requirement: Descobrir origem a partir de qualquer mídia
Ao escolher "Descobrir origem" em um card, na tela cheia, no botão sobre a mídia na página ou no menu de contexto, o sistema SHALL abrir Investigar com a imagem já selecionada e SHALL permitir buscar na web, importar resultados e descobrir a origem sem capturar o texto da página.

#### Scenario: Página com pouco texto
- **WHEN** o usuário escolhe "Descobrir origem" em uma imagem de uma página com menos de 15 caracteres de texto
- **THEN** o painel SHALL abrir com a imagem selecionada e o botão "Descobrir origem" habilitado

### Requirement: Busca na web e importação unificadas
Todas as telas que oferecem busca da imagem na web SHALL usar o mesmo componente, com o mesmo conjunto de buscadores (Google Lens, TinEye, Yandex, Bing e envio de arquivo). "Importar resultados" SHALL funcionar tanto no painel Investigar quanto no modal de investigação.

#### Scenario: Importação no modal
- **WHEN** o usuário importa resultados do TinEye enquanto o modal de investigação está aberto
- **THEN** os links importados SHALL entrar na próxima execução de "Descobrir origem" do modal

### Requirement: Rotinas ativas visíveis
Quando "Rolar e coletar" ou "Escolher na página" estiverem ligados, o painel SHALL mostrar no cabeçalho um indicador com o nome da rotina e a ação "Parar".

#### Scenario: Rolar e coletar ligado
- **WHEN** o usuário liga "Rolar e coletar"
- **THEN** o cabeçalho SHALL mostrar "Rolando a página" com o botão "Parar" até a rotina ser desligada

