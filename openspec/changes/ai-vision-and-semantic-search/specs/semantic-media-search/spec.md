## ADDED Requirements

### Requirement: Busca por conceito na mídia capturada
O dock SHALL oferecer um modo de busca por conceito (IA semântica), separado da busca de texto exato, que ordena os itens capturados pela similaridade entre a consulta do usuário e a legenda/análise de IA/título de cada item, usando embeddings gerados localmente. O modo padrão SHALL continuar sendo a busca de texto exato.

#### Scenario: Buscar por um conceito que não aparece literalmente no texto
- **WHEN** o usuário ativa a IA semântica e busca "animal felino" numa lista com itens legendados como "gato"
- **THEN** o item legendado "gato" SHALL aparecer nos resultados, ordenado pela pontuação de similaridade, mesmo sem a palavra "felino" aparecer literalmente

### Requirement: Nunca falhar em silêncio
Quando a busca por conceito não retornar nenhum resultado pontuado (por falha ao carregar o modelo, ausência de rede, ou nenhuma correspondência acima do limiar), o sistema SHALL cair para a busca de texto exato sobre a mesma consulta, em vez de mostrar uma lista vazia como se não houvesse nenhuma mídia correspondente. Quando essa queda ocorrer, o sistema SHALL indicar ao usuário que o resultado é de busca por texto, não por conceito.

#### Scenario: Modelo de embeddings indisponível
- **WHEN** o usuário ativa a IA semântica sem conexão com a internet e a busca falha ao carregar o modelo
- **THEN** os resultados SHALL ser os mesmos da busca de texto exato para a mesma consulta, e a tela SHALL indicar que a busca por conceito não retornou resultado

### Requirement: Cache de embeddings limitado e higienizado
O cache de vetores de embeddings em memória SHALL ter um tamanho máximo, descartando as entradas mais antigas ao ultrapassar o limite. Itens que deixarem de existir na lista de mídia capturada (removidos pelo usuário ou substituídos por uma nova varredura) SHALL ter seu vetor removido do cache.

#### Scenario: Nova varredura de página limpa o cache
- **WHEN** o usuário faz uma nova varredura que substitui toda a lista de mídia capturada
- **THEN** os vetores de embeddings dos itens da varredura anterior SHALL ser descartados do cache

### Requirement: Carregamento sob demanda
O módulo de busca semântica (e suas dependências de inferência local) SHALL ser carregado de forma preguiçosa (import dinâmico), apenas quando o usuário ativa a IA semântica pela primeira vez, e SHALL NOT fazer parte do carregamento inicial do painel lateral da extensão.

#### Scenario: Painel lateral abre sem baixar o módulo de IA
- **WHEN** o usuário abre o painel lateral da extensão e nunca ativa a IA semântica
- **THEN** o módulo de busca semântica e suas dependências SHALL NOT ser baixados nem executados
