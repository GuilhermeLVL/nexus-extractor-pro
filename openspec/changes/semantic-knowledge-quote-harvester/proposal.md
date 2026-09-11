## Why

Extensões tradicionais de extração web limitam-se ao download raso de arquivos soltos sem contexto, descartando o valor intelectual das páginas navegadas. Profissionais criativos, pesquisadores acadêmicos, escritores e curiosos frequentemente encontram citações, conceitos filosóficos e trechos literários associados ou não a imagens, mas não possuem uma ferramenta que conecte esse conhecimento, trace paralelos conceituais e descubra autores semelhantes sem a obrigatoriedade de APIs pagas de IA ou envio de dados privados.

Esta mudança expande o Nexus Extractor Pro para além de um simples capturador de mídia, transformando-o em um **Cognitive Web Asset & Knowledge Harvester**, capaz de minerar e associar textos, aforismos, citações filosóficas e referências literárias através de APIs abertas (Wikiquote, Wikidata SPARQL, OpenAlex) e algoritmos locais de similaridade semântica.

## What Changes

- **Módulo de Conhecimento Semântico & Citações**: Criação de painel interativo para pesquisar, colar e decompor citações, localizando autor, corrente filosófica, época e obras fundamentais.
- **Mapeador de Paralelos & Conexões Cruzadas**: Algoritmo local (TF-IDF / N-Gram) e consultas semânticas à Wikidata para sugerir pensadores contemporâneos, ideias contrapostas e conceitos irmãos.
- **Extração Híbrida Texto + Mídia**: Capacidade de capturar simultaneamente a mídia visual e o trecho de texto/citação contextual correspondente no DOM (ex: legendas de museus, parágrafos de ensaios, citações destacadas em blogs).
- **Workspace Expansível "Pesquisa & Literatura"**: Integração no seletor de workspaces para que pesquisadores possam alternar entre investigação OSINT visual e análise semântica/literária.
- **Exportação Acadêmica & Citação**: Formatação automática da citação em padrões ABNT, APA, Chicago, BibTeX e notas de rodapé Markdown com URL canônica.

## Capabilities

### New Capabilities
- `quote-semantic-discovery`: Extração, pesquisa e resolução de citações filosóficas/literárias via Wikiquote API, Wikidata SPARQL e endpoints abertos sem custo de tokens.
- `conceptual-parallel-engine`: Descoberta de autores semelhantes, escolas de pensamento e obras canônicas correlacionadas.
- `academic-citation-export`: Geração de referências estruturadas nos formatos ABNT, APA, Chicago e BibTeX com metadados do site.

### Modified Capabilities
<!-- Nenhuma modificação de requisito em specs anteriores, pois este é o primeiro módulo formal do projeto. -->

## Impact

- **Código Afetado**: Novos componentes em `src/components/` (`KnowledgeQuotesModal.tsx`, `QuoteDiscoveryPanel.tsx`), serviços em `src/services/` (`quoteKnowledgeService.ts`, `wikidataService.ts`) e tipos em `src/types.ts`.
- **APIs & Dependências**: Uso de APIs públicas REST/CORS-friendly (Wikiquote MediaWiki API, Wikidata SPARQL endpoint, OpenAlex API). Nenhuma biblioteca paga ou chave obrigatória de IA.
- **Performance**: Zero impacto na navegação básica quando o módulo não está sendo ativamente consultado.
