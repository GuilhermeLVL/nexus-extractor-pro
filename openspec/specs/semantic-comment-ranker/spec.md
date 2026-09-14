# semantic-comment-ranker Specification

## Purpose

Filtrar ruídos e spams com taxa de rejeição ≥ 90% (dataset M-MSR), calcular scores ponderados de relevância temática (0-100) e agrupar opiniões da comunidade em clusters de sentimento e perspectiva técnica.

## Requirements
### Requirement: Filtragem de Ruído e Detecção de Comentários Nulos
O sistema SHALL filtrar e descartar automaticamente comentários irrelevantes, textos padronizados de bots, mensagens deletadas, saudações rasas ou spam comercial, com taxa de rejeição de ruído igual ou superior a 90% avaliada contra o dataset M-MSR.

#### Scenario: Filtragem de comentários de bot e mensagens removidas
- **WHEN** uma discussão contém comentários com termos como "[deleted]", "[removed]", mensagens promocionais ou links curtos repetidos
- **THEN** o sistema SHALL descartar esses comentários da lista de curadoria e não contabilizá-los nos tópicos semânticos principais.

### Requirement: Ranqueamento Ponderado de Relevância Temática
O sistema SHALL calcular um score de relevância temática normalizado de 0 a 100 para cada comentário extraído, ponderando a presença de termos-chave do contexto da imagem, a densidade argumentativa e a concordância da comunidade (upvotes/reações).

#### Scenario: Ranqueamento de comentário com alta relevância técnica
- **WHEN** um comentário menciona características técnicas, autoria, época de criação ou fidelidade da imagem sob análise
- **THEN** o sistema SHALL atribuir score de relevância superior a 75 e classificá-lo no tópico de debate correspondente.

### Requirement: Agrupamento em Clusters de Opinião e Análise de Sentimento
O sistema SHALL agrupar os comentários ranqueados em clusters temáticos proporcionais (com percentuais calculados sobre o total de menções) e classificar o sentimento predominante em categorias estritas: `"positive"`, `"neutral"`, `"technical"` ou `"critical"`.

#### Scenario: Geração de clusters temáticos da comunidade
- **WHEN** múltiplos comentários debatem qualidade de texturas e iluminação da imagem
- **THEN** o sistema SHALL criar o cluster correspondente (ex: "Qualidade Gráfica & Reconstrução") com percentual estimado e uma citação literal representativa.

