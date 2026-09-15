# background-media-capture Specification

## Purpose
TBD - created by archiving change capture-pseudo-elements. Update Purpose after archive.
## Requirements
### Requirement: Fundos em pseudo-elementos e com várias camadas

A varredura SHALL capturar imagens definidas em `background-image` do próprio elemento e dos pseudo-elementos `::before` e `::after`, extraindo cada camada `url(...)` mesmo quando precedida de gradientes ou dentro de `image-set(...)`. A varredura SHALL NOT capturar URLs `data:`, `spacer.gif` nem fundos de elementos menores que 30×30 px.

#### Scenario: Foto de manchete em ::before

- **WHEN** a página desenha uma foto com `background-image: url(foto.jpg)` no `::before` de um elemento de 320×180 px
- **THEN** o dock SHALL listar `foto.jpg` como mídia de origem `background`

#### Scenario: Fundo com gradiente sobre imagem

- **WHEN** um elemento usa `background-image: linear-gradient(...), url(capa.png)`
- **THEN** o dock SHALL listar `capa.png`

#### Scenario: Ícone embutido ignorado

- **WHEN** um pseudo-elemento usa `background-image` com URL `data:image/png`
- **THEN** o dock SHALL NOT listar esse ícone

