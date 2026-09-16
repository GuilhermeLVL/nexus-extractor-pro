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

