## MODIFIED Requirements

### Requirement: Traçado de Paralelos Filosóficos e Literários
O sistema SHALL mapear e sugerir pensadores, autores, escolas conceituais e aforismos correlacionados a partir da citação ou autor analisado, incorporando cálculo de similaridade vetorial/léxica calibrada.

#### Scenario: Geração de paralelos conceituais para um pensador
- **WHEN** um autor como "Friedrich Nietzsche" é analisado
- **THEN** o sistema SHALL apresentar autores paralelos (ex: Schopenhauer, Kierkegaard), conceitos associados (ex: Niilismo, Amor Fati, Vontade de Potência) e sugestões de obras complementares com scores de relevância normalizados entre 0 e 1.

#### Scenario: Associação temática entre autores de épocas distintas
- **WHEN** o usuário pesquisa por um conceito transversal (ex: "tempo", "liberdade", "justiça")
- **THEN** o sistema SHALL retornar pensadores e citações contrastantes (ex: Agostinho de Hipona vs. Henri Bergson para "tempo") ranqueados por proximidade vetorial.
