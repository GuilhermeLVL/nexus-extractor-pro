## ADDED Requirements

### Requirement: Busca por conceito em português
A busca por conceito do dock SHALL usar um modelo de embeddings multilíngue que cubra PT-BR, com os prefixos exigidos pelo modelo, gerado localmente.

#### Scenario: Consulta em português sobre legenda em português
- **WHEN** o usuário busca "animal de estimação felino" numa lista com um item legendado "gato laranja dormindo no sofá"
- **THEN** esse item SHALL estar entre os resultados, à frente de itens sem relação

### Requirement: Limiar relativo e relevância honesta
A seleção SHALL usar um corte relativo à distribuição de scores da própria consulta, não um cosseno absoluto. A interface SHALL mostrar uma relevância normalizada (0–100%), nunca o cosseno cru.

#### Scenario: Scores comprimidos do modelo
- **WHEN** relevantes pontuam 0,87–0,89 e irrelevantes 0,78–0,83
- **THEN** só os relevantes SHALL ser selecionados, e o melhor SHALL aparecer com 100%

### Requirement: Busca híbrida
Com a busca por conceito ativa, itens que casam pelo texto digitado SHALL continuar na lista, à frente dos que só casam por conceito.

#### Scenario: Palavra exata presente
- **WHEN** um item contém literalmente a palavra buscada, mas o modelo não o seleciona
- **THEN** o item SHALL continuar nos resultados
