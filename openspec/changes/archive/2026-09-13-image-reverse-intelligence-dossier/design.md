# Design: Image Reverse Intelligence & Deep Dossier Pipeline

## Architecture Overview & 5-Stage Pipeline

```
[Imagem / Snip / Recorte]
           │
           ▼
[Estágio 1: Impressão Digital & Vetorização (/api/dossier/vectorize)]
  ├── Cálculo de Hash Perceptual (pHash 64-bit) com tolerância Hamming ≤ 5 (Benchmark DISC21)
  ├── Extração de Proporção, Dimensões e Paleta Cromática Dominante
  └── Impressão Digital de Identificação Rápida
           │
           ▼
[Estágio 2: Descoberta de Fontes / Reverse Search Engine Links & Auto-Discovery]
  ├── Motores de Terceiros: Google Lens, TinEye (MatchEngine), Yandex, Bing Visual
  └── Ingestão de URLs das Páginas (Colar URLs ou Coleta Automatizada)
           │
           ▼
[Estágio 3: Web Scraping & Ingestão de Páginas (/api/dossier/scrape-sources)]
  ├── Headers de Navegador & Sanitização HTML (Eliminação de scripts/cookies/ads)
  ├── Extração de Artigo Principal (Readability / Título / Data UTC / Autor)
  └── Extração de Árvore de Comentários & Reações (Reddit JSON API / Blogs / Fóruns)
           │
           ▼
[Estágio 4: Ranqueamento Semântico & Filtragem de Ruído (/api/dossier/generate)]
  ├── Filtragem de Ruído (Disclaimers de bots, spam comercial, mensagens deletadas)
  ├── Ranqueamento por Alinhamento Temático com o Assunto da Imagem (Score 0-100)
  └── Clusterização por Categorias de Opinião e Sentimento (M-MSR / NewsCLIPpings)
           │
           ▼
[Estágio 5: Síntese e Formatação do Dossiê de Inteligência (/api/dossier/generate)]
  ├── Identificação Canônica da Entidade & Origem Histórica
  ├── Linha do Tempo de Proveniência (NIST MFC-Prov: origem, remaster, viralização)
  ├── Análise Crítica dos Comentários e Citações Relevantes
  ├── Perfil do Público Consumidor (Comunidades & Nichos)
  └── Exportação Estruturada (Markdown Executivo com Bullet Points, JSON, Cópia 1-Click)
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
