# ux-visual-a11y Specification

## Purpose
TBD - created by archiving change ux-phase4-visual-a11y. Update Purpose after archive.
## Requirements
### Requirement: Texto legível com no mínimo 12 px
Todo texto da interface da extensão (painel, Investigar, modais, detalhes da mídia, tela cheia, ferramentas, popup e interface injetada nas páginas) SHALL ter tamanho de fonte de no mínimo 12 px.

#### Scenario: Classes e estilos abaixo de 12 px
- **WHEN** o teste de interface varre os componentes da extensão, o popup e os estilos injetados
- **THEN** o teste SHALL falhar se encontrar `text-[8px]`, `text-[9px]`, `text-[10px]`, `text-[11px]` ou `font-size` abaixo de 12 px

### Requirement: Tema claro, escuro ou do sistema
O usuário SHALL poder escolher o tema "Sistema", "Escuro" ou "Claro" nas configurações do painel e no popup. "Sistema" SHALL ser o padrão e SHALL seguir `prefers-color-scheme`. A escolha SHALL ser guardada em `chrome.storage.local` na chave `nexus_theme` e SHALL valer para o painel, os modais e o popup sem recarregar a página.

#### Scenario: Sistema em modo claro
- **WHEN** o tema é "Sistema" e o navegador informa `prefers-color-scheme: light`
- **THEN** o painel e o popup SHALL exibir o tema claro

#### Scenario: Troca manual
- **WHEN** o usuário escolhe "Escuro" nas configurações do painel
- **THEN** o painel SHALL mudar para o tema escuro na hora e o popup SHALL abrir no tema escuro

### Requirement: Contraste AA nos dois temas
Nos temas claro e escuro, o texto SHALL ter contraste de no mínimo 4,5:1 e os componentes e ícones informativos SHALL ter no mínimo 3:1. Os alvos de clique SHALL ter no mínimo 24×24 px.

#### Scenario: Verificação automática
- **WHEN** o axe-core (WCAG 2.2 AA) roda na grade do painel, na tela cheia, no modal "Descobrir origem", em Investigar e no popup, em cada tema
- **THEN** o resultado SHALL ter zero violações

### Requirement: Interface injetada na paleta neutra
Os elementos que a extensão injeta nas páginas (barra sobre a mídia, recorte, painel de origem, controles de vídeo, botão de importar resultados e aviso de envio) SHALL usar uma paleta neutra definida por variáveis CSS. Cores de destaque SHALL indicar só estado: âmbar para aviso, vermelho para erro e verde para sucesso. Esses elementos SHALL NOT usar brilhos (glow) nem degradês decorativos.

#### Scenario: Estilos injetados
- **WHEN** o teste de interface varre `extension/content.js` e `extension/styles.css`
- **THEN** o teste SHALL falhar se encontrar cores das famílias slate, ciano ou azul decorativo, ou sombras de brilho coloridas

### Requirement: Logo e fontes únicos, sem chamada de rede
O popup, o painel e a landing SHALL usar o mesmo logo (o hexágono do ícone da extensão). A extensão e a landing SHALL usar as fontes do sistema e SHALL NOT carregar fontes de servidores externos. O `index.html` SHALL declarar `lang="pt-BR"`.

#### Scenario: Abrir o painel sem internet
- **WHEN** o painel é aberto numa página sem acesso à internet
- **THEN** nenhum pedido a `fonts.googleapis.com` ou `fonts.gstatic.com` SHALL ser feito e o texto SHALL aparecer na fonte do sistema

