# unified-media-editor Specification

## Purpose
TBD - created by archiving change unified-media-editor-phase1. Update Purpose after archive.
## Requirements
### Requirement: Uma tela única para editar uma mídia
O sistema SHALL oferecer um único modal de edição com as seções Ajustar, Cortar e converter, Pintar e Remover fundo, substituindo os modais separados de pintura, conversão/corte e remoção de fundo. O usuário SHALL poder combinar corte, pintura, remoção de fundo e ajustes antes de um único salvamento.

#### Scenario: Cortar, ajustar e pintar antes de salvar
- **WHEN** o usuário corta a imagem, aumenta a saturação e desenha um traço com o pincel, nessa ordem, sem fechar a tela
- **THEN** o "Baixar imagem editada" SHALL gerar um arquivo com o corte, o ajuste de saturação e o traço aplicados juntos

### Requirement: Ajustes com intensidade, não liga/desliga
Cada ajuste de Brilho, Contraste, Saturação, Desfoque, Temperatura, Preto e branco e Realce SHALL ter um controle de intensidade de 0 a 100, com pré-visualização atualizada em tempo real. Negativo e Espelhar SHALL permanecer como alternância simples (liga/desliga), por serem operações sem intensidade com sentido visual.

#### Scenario: Ajustar intensidade da saturação
- **WHEN** o usuário move o slider de Saturação para 30
- **THEN** a pré-visualização SHALL mostrar a imagem com saturação parcial (nem a original, nem o máximo do efeito), atualizada sem recarregar a tela

### Requirement: Pilha de ajustes não destrutiva
Cada ajuste aplicado SHALL aparecer numa lista com nome, controle de intensidade, alternância de visibilidade e remoção. Ocultar ou remover um ajuste SHALL NOT afetar os demais ajustes da pilha. A pilha SHALL ser recalculada a partir da imagem original a cada mudança, nunca regravando a imagem-fonte antes do salvamento.

#### Scenario: Ocultar um ajuste sem perder os outros
- **WHEN** o usuário aplica Saturação e Desfoque, depois oculta só o Desfoque
- **THEN** a pré-visualização SHALL mostrar a Saturação aplicada e o Desfoque revertido, e reexibir o Desfoque ao marcar visível de novo SHALL restaurar a mesma intensidade configurada antes

### Requirement: Erros declarados, nunca falha silenciosa
Quando uma operação de edição não puder ser concluída (por exemplo, remoção de fundo numa imagem bloqueada por CORS), o sistema SHALL mostrar o motivo ao usuário. O sistema SHALL NOT apresentar um resultado incompleto ou vazio como se fosse o resultado final sem aviso.

#### Scenario: Remover fundo falha por CORS
- **WHEN** o usuário tenta remover o fundo de uma imagem que o navegador não consegue ler por política de CORS
- **THEN** a tela SHALL mostrar uma mensagem explicando que o site bloqueia a leitura dos pixels, sem gerar um PNG vazio ou corrompido como se fosse o resultado

### Requirement: Ajuste aplicado só numa área da imagem
Cada ajuste da pilha SHALL poder ser aplicado à imagem toda ou só a uma área pintada pelo usuário com o pincel de máscara. A escolha entre "toda a imagem" e "só esta área" SHALL ser feita por ajuste, não de forma global para a tela inteira.

#### Scenario: Aplicar saturação só numa área
- **WHEN** o usuário escolhe "só esta área" para o ajuste de Saturação e pinta uma região no centro da imagem
- **THEN** a pré-visualização SHALL mostrar a saturação alterada dentro da área pintada e a imagem original fora dela

### Requirement: Controle de Fluxo e Pluma no pincel de máscara
O pincel de máscara SHALL ter dois controles: Fluxo (intensidade de cada passada, 0 a 100, permitindo construir o efeito aos poucos com passadas repetidas) e Pluma (dureza da borda, 0 a 100, de borda nítida a borda suave).

#### Scenario: Repetir uma passada com fluxo baixo
- **WHEN** o usuário pinta duas vezes sobre a mesma área com Fluxo em 30
- **THEN** a região onde as duas passadas se sobrepõem SHALL ter o ajuste mais forte do que uma área pintada uma única vez

#### Scenario: Pluma alta
- **WHEN** a Pluma está em 100
- **THEN** a transição entre a área afetada e a área não afetada SHALL ser gradual, sem uma borda nítida visível

### Requirement: Máscara não é mais destrutiva que o resto da pilha
Trocar a abrangência de um ajuste entre "toda a imagem" e "só esta área", ou desfazer o último traço da máscara, SHALL NOT afetar os demais ajustes da pilha nem exigir refazer o que já foi pintado nos outros ajustes.

#### Scenario: Desfazer o último traço
- **WHEN** o usuário pintou três traços na máscara de um ajuste e desfaz o último
- **THEN** os dois primeiros traços SHALL continuar valendo e os outros ajustes da pilha SHALL permanecer inalterados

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

