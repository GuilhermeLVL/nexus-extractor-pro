## ADDED Requirements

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
