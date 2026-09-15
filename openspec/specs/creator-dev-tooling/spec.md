# creator-dev-tooling Specification

## Purpose
TBD - created by archiving change creator-and-dev-tools. Update Purpose after archive.
## Requirements
### Requirement: Conversão de formato no lote

Com a opção de conversão ativa, o download em lote SHALL converter imagens WebP e AVIF para o formato escolhido (PNG ou JPEG). Todo arquivo do ZIP SHALL ter a extensão correspondente ao seu MIME real, e o manifesto SHALL registrar o `mimeType` de cada item.

#### Scenario: WebP convertido para PNG

- **WHEN** o lote contém uma imagem WebP e a opção "Converter para PNG" está ativa
- **THEN** o ZIP SHALL conter o arquivo `.png` com assinatura PNG válida

#### Scenario: Sem conversão

- **WHEN** a opção de conversão está desligada e o lote contém uma imagem WebP
- **THEN** o arquivo SHALL ser salvo com extensão `.webp`

### Requirement: CSS para Tailwind com estilos reais

O Inspector SHALL converter para Tailwind apenas estilos computados obtidos do elemento na página. Quando o elemento não estiver disponível, SHALL exibir o motivo (elemento ausente, iframe de outra origem ou sem resposta da página) e SHALL NOT exibir classes inventadas.

#### Scenario: Elemento na página

- **WHEN** o usuário abre o Inspector de uma imagem ainda presente na página
- **THEN** o Inspector SHALL exibir classes derivadas de `getComputedStyle` do elemento

### Requirement: Snippets sem dimensões inventadas

O DevToolsPanel SHALL usar as dimensões medidas da mídia. Quando elas forem desconhecidas, SHALL omitir `aspect-ratio`, `width` e `height` nos snippets e SHALL NOT usar valores fixos. O `type` do `<source>` e as extensões SHALL refletir o formato real.

#### Scenario: Dimensões desconhecidas

- **WHEN** a mídia não tem largura e altura conhecidas e a imagem não pode ser medida
- **THEN** o snippet `<picture>` SHALL NOT conter `width`, `height` nem `aspect-ratio`

### Requirement: Paleta com HSL real e exportação

A cor capturada pelo conta-gotas SHALL ter HSL calculado a partir do hex. A paleta SHALL poder ser exportada como variáveis CSS e como arquivo `.ase` válido (ASEF 1.0).

#### Scenario: Exportação ASE

- **WHEN** o usuário exporta uma paleta de 3 cores em `.ase`
- **THEN** o arquivo SHALL começar com `ASEF`, versão 1.0, e conter 3 blocos de cor RGB

### Requirement: Transparência declarada pelo que é

O filtro de transparência do dock SHALL se chamar "formato com transparência" (PNG, WebP, GIF, SVG). O Inspector SHALL informar se a imagem tem pixels com transparência, verificando os pixels decodificados.

#### Scenario: PNG opaco

- **WHEN** o Inspector abre um PNG sem pixels transparentes
- **THEN** o sistema SHALL exibir "sem transparência"

### Requirement: Sem código morto de ZIP offscreen

A extensão SHALL NOT registrar o documento offscreen nem a permissão `offscreen` enquanto nenhum fluxo o utilizar.

#### Scenario: Manifesto

- **WHEN** o manifesto é carregado
- **THEN** a lista de permissões SHALL NOT conter `offscreen`

