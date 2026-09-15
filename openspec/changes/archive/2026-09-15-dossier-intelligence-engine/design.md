## Context

O Nexus Extractor Pro evoluiu de uma ferramenta de captura e raspagem passiva de DOM para uma plataforma investigativa de inteligência visual e textual. No entanto, a auditoria crítica de 2026-09-14 (`audit/reports/13-auditoria-critica-2026-09-14.md`) revelou que o gerador de dossiês anterior operava com dados sintéticos ("Rebecca Chambers", pontuações arbitrárias, comentários fabricados e pHash fixo) quando requisições externas falhavam ou quando não havia serviço de busca reversa conectado.

O objetivo deste design é estabelecer uma arquitetura profissional e auditável de inteligência de proveniência, que execute buscas reversas reais na web pública indexada, rastreie aparições, ordene ocorrências por data de publicação e por relevância, e gere um dossiê executivo navegável baseado no princípio inegociável de **Zero Alucinação**.

## Goals / Non-Goals

**Goals:**
- **Engine de Rastreamento de Aparições Multi-Provedor**: Arquitetura modular de adapters para busca reversa de imagem e texto (Google Cloud Vision Web Detection, Google Lens/SERP, Internet Archive Wayback Machine CDX e TinEye).
- **Linha do Tempo e Origem Forense**: Algoritmo de identificação da aparição mais antiga documentada na internet através de carimbos da Wayback Machine, metadados canônicos estruturados (`datePublished`, Schema.org, OpenGraph) e cabeçalho `Last-Modified`.
- **Ranqueamento Multi-Critério**: Mecanismo de ordenação configurável pelo usuário: (a) Cronológica (mais antiga para mais recente / mais recente para mais antiga) e (b) Relevância (similaridade visual via pHash/CLIP, autoridade do domínio e densidade semântica).
- **Contrato Estrito de Dados (Dossiê v2)**: Schema formal tipado em TypeScript com verificação criptográfica (SHA-256, pHash), grafo relacional de entidades e relatório em Markdown estruturado em bullet points e links canônicos.
- **Transparência e Anti-Alucinação**: O dossiê lista explicitamente dados não encontrados ou ferramentas indisponíveis no bloco `unverifiedOrUnavailable`, garantindo que nada seja inventado.
- **Módulo de Automação Especializada**: Microsserviço de background (Python / TypeScript FastWorker) para orquestrar scraping resiliente, extração de keyframes de vídeo e verificação de arquivamento sem bloquear a extensão.

**Non-Goals:**
- Quebra de proteções de paywalls privados ou extração forçada de redes fechadas sem consentimento do usuário.
- Renderização pesada de modelos generativos de vídeo localmente.

## Decisions

### Decisão 1: Arquitetura em Três Camadas (Client Extension ↔ Orchestrator API ↔ Worker Engines)
- **Escolha**: Manter a extensão Chrome focada em UX rápida (seleção de região Lens, atalho de teclado, visualização de dock) e delegar todo o trabalho pesado de OSINT, scraping de múltiplas fontes e consultas a APIs para o servidor de inteligência local (`/api/dossier/*`) e workers de automação em background.
- **Alternativa descartada**: Fazer a extensão disparar dezenas de `fetch` diretos a sites externos. Isso falha devido a restrições de CORS, bloqueios de Cloudflare e estouro de memória da aba.

### Decisão 2: Hierarquia de Resolução de Data de Aparição (Origin Provenance)
- **Escolha**: Uma ordem determinística de precedência para cravar a data em que um conteúdo apareceu:
  1. *Wayback Machine CDX timestamp* (prova arquivística imutável).
  2. *Schema.org JSON-LD / OpenGraph (`datePublished`, `article:published_time`)* extraídos do HTML original.
  3. *Cabeçalho HTTP `Last-Modified`* do ativo estático.
  4. *Data de indexação da SERP* (Google Search result snippet).
  5. *Indeterminada* (explicitamente rotulada como não verificada, nunca inventada).
- **Alternativa descartada**: Permitir que LLMs infiram datas sem links ou fontes primárias comprovadas.

### Decisão 3: Contrato Anti-Alucinação Estrito
- **Escolha**: Toda resposta de dossiê possui um array obrigatório `sources` com links verificados HTTP 200/OK, trechos literais citados e um array `unverifiedOrUnavailable` detalhando por que certos dados (ex: comentários de usuários) não estavam presentes.
- **Alternativa descartada**: Preenchimento de campos vazios com templates heurísticos.

### Decisão 4: Suporte Multimodal Nativo (Imagens, Textos e Vídeos)
- **Escolha**:
  - *Imagens*: vetorização SHA-256 real + cálculo de pHash (Hamming distance) + Google Vision Web Detection.
  - *Textos*: extração de citações canônicas + busca exata por n-grams no Google Search.
  - *Vídeos*: extração de keyframes representativos (via OpenCV/FFmpeg) e transcrição de trecho de áudio (via Whisper) para submissão aos pipelines de imagem e texto.

## Risks / Trade-offs

- **[Risco: Rate-limiting ou custos em APIs de terceiros (Google Vision / SerpApi)]** → *Mitigação*: Cache inteligente local baseado em SHA-256 dos ativos; uso de fontes públicas gratuitas prioritárias (Wayback Machine CDX API, scrapers com Trafilatura) antes de acionar APIs pagas.
- **[Risco: Bloqueios de anti-bot (Cloudflare, CAPTCHA) em sites externos]** → *Mitigação*: Uso de cabeçalhos de navegador limpos, backoff exponencial, e isolamento de falha por fonte (uma fonte que falha recebe status `failed_scrape`, mas o lote continua normalmente).
- **[Risco: Latência na montagem de dossiês completos]** → *Mitigação*: Streaming de eventos ou retorno incremental (o cliente recebe a impressão digital e o primeiro lote de aparições imediatamente, enquanto o crawler de metadados aprofunda a linha do tempo em segundo plano).

## Migration Plan

1. Definir os novos tipos e interfaces em `src/types/dossier.ts`.
2. Implementar os módulos de serviço de rastreamento e busca reversa em `src/services/dossier/`.
3. Criar os endpoints correspondentes no `server.ts` sob `/api/dossier/*`.
4. Atualizar os componentes de UI (`DossierSidePanel.tsx` e `NexusUnifiedDossierModal.tsx`) para renderizar a timeline de proveniência real, os bullet points auditáveis e a lista de itens indisponíveis.
5. Adicionar suíte de testes unitários e de integração para validar a ausência total de dados sintéticos e a correta ordenação cronológica.
