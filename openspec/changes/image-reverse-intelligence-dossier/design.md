# Design: Image Reverse Intelligence & Deep Dossier Pipeline

## Architecture Overview

O pipeline é composto por quatro estágios fundamentais:

```
[Imagem / Snip / Recorte]
           │
           ▼
[Estágio 1: Descoberta de Fontes / Reverse Search Engine Links & Auto-Discovery]
  ├── Motores de Terceiros: Google Lens, TinEye, Yandex, Bing Visual
  └── Ingestão de URLs das Páginas (Colar URLs ou Coleta Automatizada)
           │
           ▼
[Estágio 2: Web Scraping & Ingestão de Páginas (/api/dossier/scrape-sources)]
  ├── Headers de Navegador & Sanitização HTML
  ├── Extração de Artigo Principal (Readability / Título / Data / Autor)
  └── Extração de Árvore de Comentários & Reações (Reddit / Blogs / Fóruns)
           │
           ▼
[Estágio 3: Ranqueamento Semântico & Embeddings (/api/dossier/analyze-rank)]
  ├── Filtragem de Ruído (Disclaimers, Bot Spam, Comentários Vagos)
  ├── Ranqueamento por Alinhamento Temático com o Assunto da Imagem
  └── Clusterização por Categorias de Opinião e Sentimento
           │
           ▼
[Estágio 4: Síntese e Formatação do Dossiê de Inteligência (/api/dossier/generate)]
  ├── Identificação Canônica da Entidade & Origem Histórica
  ├── Linha do Tempo de Proveniência (Timeline de Disseminação)
  ├── Análise Crítica dos Comentários e Citações Relevantes
  ├── Perfil do Público Consumidor (Comunidades & Nichos)
  └── Exportação Estruturada (Markdown Executivo, JSON, Cópia 1-Click)
```

## Backend Services & Endpoints (`server.ts`)

1. `POST /api/dossier/scrape-sources`:
   - Entrada: `{ sources: string[], imageContext?: string }`
   - Ação: Executa requisição paralela com controle de concorrência e timeout de 6s em cada URL.
   - Extrai: Metadados OpenGraph/JSON-LD, texto limpo do artigo, tags de cabeçalho, blocos de comentários de fóruns/Reddit/redes.
   - Saída: `Array<ScrapedSourceData>` com contagem de comentários e texto estruturado.

2. `POST /api/dossier/generate`:
   - Entrada: `{ imageUrl: string, title?: string, dimensions?: string, sources?: string[], customNotes?: string }`
   - Ação: Se fontes fornecidas, orquestra o scraping primeiro; alimenta o Gemini 2.5 Flash (ou motor heurístico semântico) com a imagem e os textos reais raspados das páginas.
   - Prompt com Saída Estruturada JSON:
     - `entityName`, `category`, `earliestDateEstimate`, `primarySourceEstimate`
     - `provenanceTimeline` (eventos históricos cronológicos)
     - `publicSentimentAnalysis` (resumo das opiniões, clusters de debate, sentimento geral)
     - `audienceProfiles` (quem são as pessoas que interagem com essa imagem, nichos de interesse)
     - `curatedComments` (comentários mais relevantes com autor, plataforma, alinhamento e texto)
     - `analyzedSources` (artigos analisados, trechos extraídos)
     - `markdownDossier` (dossiê completo pronto para leitura executiva)

## Frontend Redesign & Limpeza de UI

1. **Unificação dos Modais de Dossiê e Busca Reversa**:
   - Eliminar a duplicidade entre o `NexusOriginDossierPanel` e `ReverseSearchModal`.
   - O painel/modal passa a ter duas abas harmoniosas:
     - **Aba 1: Metabusca & Fontes Reversas** (acesso a Google Lens, TinEye, Bing, Yandex + lista de links encontrados).
     - **Aba 2: Dossiê de Inteligência & Comentários** (resumo da imagem, linha do tempo, o que as pessoas dizem, perfis do público, comentários minerados e exportação Markdown).
2. **Remoção de Duplicidades**:
   - Descentralizar os modais: abrir a partir de um estado centralizado e não recriar `<ReverseSearchModal>` e `<ArtStudioModal>` em 3 componentes ao mesmo tempo.
   - Limpar badges redundantes no feed simulado: os botões de ação inline aparecem suavemente no hover ou sob demanda, e não como círculos brilhantes fixos tampando avatares e fotos.
   - Ajustar o posicionamento do dock lateral para não colidir com o cabeçalho/navbar.
