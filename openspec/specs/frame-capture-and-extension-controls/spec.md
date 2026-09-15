# frame-capture-and-extension-controls Specification

## Purpose
TBD - created by archiving change capture-frames-and-extension-ux. Update Purpose after archive.
## Requirements
### Requirement: Captura em iframes

O content script SHALL varrer mídias em todos os frames da página, inclusive iframes de outra origem. Em subframes, SHALL executar apenas a varredura e o envio de itens ao frame principal, e SHALL NOT criar dock, sniper, Lens, badges, atalhos de teclado nem responder ao popup.

#### Scenario: Imagem dentro de iframe de outra origem

- **WHEN** a página contém um iframe de outra origem com uma imagem visível
- **THEN** o dock do frame principal SHALL listar a imagem, marcada como originada de iframe

#### Scenario: Subframe não duplica interface

- **WHEN** a página tem iframes
- **THEN** SHALL existir um único container do dock, no frame principal

### Requirement: Controles do popup refletem o estado real

O popup SHALL exibir o estado real da extensão (ativa, pausada ou desativada) e a contagem de mídias calculada pela mesma varredura do dock. Com o toggle "Dock" desligado, o sistema SHALL NOT abrir o dock por atalho ou comando.

#### Scenario: Dock desativado no popup

- **WHEN** o usuário desliga o toggle "Dock" e pressiona Alt+X
- **THEN** o dock SHALL permanecer fechado

### Requirement: Atalhos com foco no dock

Alt+X (fechar o dock) e Alt+S (Nexus Lens) SHALL funcionar com o foco dentro do iframe do dock.

#### Scenario: Alt+X dentro do dock

- **WHEN** o foco está no campo de busca do dock e o usuário pressiona Alt+X
- **THEN** o dock SHALL fechar

### Requirement: Sniper captura pelo botão

O botão CAPTURAR do cartão do sniper SHALL adicionar a mídia apontada ao dock.

#### Scenario: Clique em CAPTURAR

- **WHEN** o modo sniper está ativo e o usuário clica em CAPTURAR sobre uma imagem
- **THEN** a imagem SHALL aparecer no dock

### Requirement: Tamanho mínimo do dock

O dock SHALL permitir redimensionamento até 320×400 px e SHALL NOT reduzir abaixo desse tamanho.

#### Scenario: Redimensionar abaixo do mínimo

- **WHEN** o usuário arrasta a alça para 200×200
- **THEN** o dock SHALL ficar com 320×400

### Requirement: Exportação CSV segura

A exportação CSV SHALL neutralizar células iniciadas por `=`, `+`, `-` ou `@` com o prefixo `'` e SHALL escapar aspas conforme RFC 4180.

#### Scenario: Título malicioso

- **WHEN** um item tem título `=HYPERLINK("http://x")`
- **THEN** a célula exportada SHALL começar com `'=`

