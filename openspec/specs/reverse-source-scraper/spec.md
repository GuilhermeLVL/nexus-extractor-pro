# reverse-source-scraper Specification

## Purpose

Ingerir e raspar URLs públicas de páginas onde a imagem ou ativo foi localizado, extraindo títulos canônicos, datas UTC, autores, parágrafos higienizados e comentários de usuários com timeout estrito de 7000ms e controle de concorrência.
## Requirements
### Requirement: Ingestão Resiliente e Web Scraping de Fontes Reversas
O sistema SHALL ingerir URLs públicas de páginas onde a imagem ou ativo foi localizado, realizando raspagem de conteúdo assíncrona no backend (`POST /api/dossier/scrape-sources`) com timeout estrito de até 7000ms por requisição, controle de concorrência e extração de metadados forenses de publicação (`datePublished`, `Last-Modified`, Schema.org).

#### Scenario: Raspagem de artigo e discussão em fórum ou site de notícias
- **WHEN** o usuário ou o motor de automação submete URLs de páginas externas
- **THEN** o sistema SHALL extrair o título canônico da página, data de publicação em formato UTC e origem da data, nome do autor original, resumo dos parágrafos principais do artigo e lista de comentários de usuários estritamente reais, mantendo vazia a lista de comentários quando não houver seção de discussão.

#### Scenario: Falha de conexão ou restrição de acesso a URL externa
- **WHEN** uma das URLs fornecidas retorna erro HTTP (403, 404, 500) ou atinge o timeout de 7 segundos
- **THEN** o sistema SHALL registrar a falha na fonte individual mantendo o status `"failed"`, sem interromper o processamento das demais fontes do lote e preenchendo o contexto com os dados das fontes bem-sucedidas.

### Requirement: Higienização de Conteúdo e Eliminação de Boilerplate
O sistema SHALL sanitizar o HTML das páginas raspadas, removendo tags de script, estilo, menus de navegação, disclaimers de cookies e anúncios publicitários antes de submeter o texto ao motor de análise semântica.

#### Scenario: Eliminação de tags e texto ruidoso
- **WHEN** a página web raspada contém banners de consentimento de cookies, scripts de rastreamento e tags de rodapé
- **THEN** o sistema SHALL descartar esses fragmentos e preservar estritamente os parágrafos de conteúdo textual e citações com tamanho superior a 40 caracteres.

