## ADDED Requirements

### Requirement: Camadas de conteúdo posicionáveis
O editor SHALL oferecer uma seção "Camadas" onde o usuário pode adicionar camadas de conteúdo do tipo texto, forma (retângulo ou elipse) ou imagem (uma segunda imagem sobreposta), cada uma independente da pilha de ajustes e do traço de pintura. Cada camada SHALL ter posição e tamanho próprios sobre o canvas.

#### Scenario: Adicionar uma camada de texto
- **WHEN** o usuário adiciona uma camada de texto e digita um conteúdo
- **THEN** o texto SHALL aparecer sobre a imagem na pré-visualização, na posição padrão, e SHALL passar a existir na lista de camadas de conteúdo

#### Scenario: Adicionar uma camada de imagem
- **WHEN** o usuário escolhe um arquivo de imagem local para adicionar como camada
- **THEN** essa imagem SHALL aparecer sobreposta à imagem principal, como uma camada própria que pode ser movida e redimensionada, sem alterar a imagem principal

### Requirement: Mover e redimensionar uma camada de conteúdo
Ao selecionar uma camada de conteúdo, o canvas SHALL mostrar sua área com uma alça de redimensionar. Arrastar o corpo da camada SHALL mover; arrastar a alça SHALL redimensionar. Uma camada dentro de um grupo SHALL mover ou redimensionar os demais membros do grupo pela mesma variação.

#### Scenario: Mover uma camada de texto
- **WHEN** o usuário arrasta uma camada de texto selecionada para outra posição do canvas
- **THEN** a posição da camada SHALL atualizar imediatamente na pré-visualização, sem afetar a posição de outras camadas fora do grupo

#### Scenario: Redimensionar move os membros do grupo junto
- **WHEN** duas camadas estão agrupadas e o usuário arrasta a alça de redimensionar de uma delas
- **THEN** a outra camada do grupo SHALL redimensionar/mover pela mesma variação, mantendo a posição relativa entre as duas

### Requirement: Reordenar, duplicar e excluir camadas de conteúdo
A lista de camadas de conteúdo SHALL permitir reordenar (arrastando na lista ou pelos botões subir/descer), duplicar (com um pequeno deslocamento de posição, para a cópia não ficar exatamente sobre a original) e excluir cada camada, sem afetar a pilha de ajustes nem o traço de pintura.

#### Scenario: Reordenar muda a ordem de sobreposição
- **WHEN** o usuário arrasta uma camada para cima de outra na lista
- **THEN** a pré-visualização SHALL redesenhar essa camada por cima da outra, refletindo a nova ordem

#### Scenario: Duplicar uma camada
- **WHEN** o usuário duplica uma camada de forma
- **THEN** SHALL existir uma nova camada com o mesmo conteúdo, levemente deslocada, sem alterar a camada original

### Requirement: Agrupar e desagrupar camadas de conteúdo
O usuário SHALL poder selecionar duas ou mais camadas de conteúdo e agrupá-las; camadas de um grupo SHALL mover e redimensionar juntas. Desagrupar SHALL devolver cada camada ao controle independente, preservando posição, tamanho e conteúdo de cada uma.

#### Scenario: Desagrupar preserva as camadas
- **WHEN** o usuário desagrupa um grupo de duas camadas
- **THEN** as duas camadas SHALL continuar existindo com a mesma posição, tamanho e conteúdo de antes, agora movíveis de forma independente

### Requirement: Exportar achatando ou preservando as camadas
"Baixar imagem editada" SHALL continuar gerando um único arquivo raster (PNG/JPEG/WebP) com a imagem ajustada, as camadas de conteúdo e o traço de pintura compostos, na ordem: imagem ajustada, camadas de conteúdo (na ordem da lista), traço de pintura por cima. O editor SHALL também oferecer "Salvar projeto", que preserva a estrutura de camadas (pilha de ajustes, corte/formato e camadas de conteúdo) num arquivo que "Abrir projeto" SHALL poder reabrir para continuar editando.

#### Scenario: Baixar imagem editada compõe tudo num só arquivo
- **WHEN** o usuário tem um ajuste de saturação, uma camada de texto e um traço de pintura, e clica em "Baixar imagem editada"
- **THEN** o arquivo baixado SHALL mostrar os três juntos, e não SHALL existir mais como camadas separadas dentro dele

#### Scenario: Salvar e reabrir um projeto preserva as camadas
- **WHEN** o usuário salva um projeto com uma camada de texto e uma camada de forma, fecha o editor e depois abre esse projeto de novo
- **THEN** as duas camadas de conteúdo SHALL reaparecer com a mesma posição, tamanho e conteúdo, ainda editáveis de forma independente
