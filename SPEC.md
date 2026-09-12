# 📄 ESPECIFICAÇÃO MESTRA (SPEC.md): NEXUS EXTRACTOR PRO v8.0

**Documento:** Especificação Técnica, Arquitetural e de Produto (Spec-Driven Development)  
**Status:** Aprovado para Implementação de Engenharia  
**Versão:** 8.0.0-PROD  
**Data:** Setembro de 2026  
**Responsáveis:** Head of Product, Principal AI Engineer, Staff UX Architect  

---

## 1. Problema & Objetivo (O que e Por que)

### 1.1 O Problema
O ecossistema de captura, extração e mineração de ativos web encontra-se quebrado por três fatores estruturais:
1. **Quebra Tecnológica do Chrome Manifest V3 (MV3):** A substituição do `webRequestBlocking` por `declarativeNetRequest` e o ciclo de vida efêmero dos Service Workers destruiu mais de 60% das ferramentas históricas de download de vídeo HLS/m3u8, que agora sofrem com congelamento e downloads corrompidos.
2. **Degradação para Adware & Telemetria Obscura:** Extensões legadas (Imageye, Fatkun) introduziram rastreamento invasivo de navegação e paywalls abusivos para operações triviais.
3. **Amadorismo Funcional e Falta de Inteligência:** Ferramentas existentes limitam-se a varrer tags `<img>` superficiais, ignorando streams de vídeo, código SVG vetorial limpo, classes CSS modernas (Tailwind v4), e entregam arquivos desordenados sem metadados, sem hashes de integridade e sem suporte a fluxos reais de trabalho (Desenvolvedores, Artistas, Investigadores e Usuários Avançados).

### 1.2 O Objetivo
Construir a **Estação de Trabalho Local-First Definitiva de Mineração de Mídia e Ativos Web**, substituindo ferramentas fragmentadas por uma arquitetura industrial, performática, observável com LLMOps (Langfuse), validada por datasets científicos (Promptfoo) e com uma interface minimalista de alta densidade inspirada nos padrões Raycast e Linear.

---

## 2. Escopo do Projeto (Inclusions / Exclusions)

### 2.1 No Escopo (In-Scope)
* **Arquitetura MV3 Híbrida:** Service Worker para interceptação não-bloqueante + *Offscreen Documents* para processamento pesado (JSZip assíncrono, desfragmentação HLS e geração de blobs).
* **Consolidação de UX/UI:** Eliminação de modais duplicados em 3 camadas e refatoração do componente monolítico (`NexusExtractorDock.tsx` com 2.400 linhas) em arquitetura modular baseada em Command Palette (⌘K) e Surface Ladder.
* **4 Perfis de Trabalho de Nível Industrial:**
  1. **Perfil Usuário:** Download limpo em lote, ZIP assíncrono em memória, desduplicação pHash, feed sem ruído e leitor de mídias protegidas via PiP.
  2. **Perfil Busca & Forense (OSINT):** Metabusca reversa coordenada, hash criptográfico SHA-256 de integridade, extração de metadados Schema.org/OpenGraph e árvore hierárquica de comentários (Reddit/Twitter/Instagram).
  3. **Perfil Desenvolvedor:** Otimizador de SVG com SVGO nativo, conversor real de CSS computado para classes Tailwind CSS v4, exportador para componentes React (JSX) e gerador de pares de dataset (`.jpg` + `.txt`) para treinamento de IA.
  4. **Perfil Artista & Designer:** Extração de paleta cromática dominante com cores HEX/HSL, engenharia reversa de prompts (Image-to-Prompt estruturado para Midjourney v6 e Flux.1), conversor de WebP para PNG/JPG sem perda e visualizador de referências com grid de proporção.
* **Pipeline de IA Confiável & LLMOps:**
  * Saídas 100% estruturadas via `responseSchema` (eliminação de alucinações e parsing manual).
  * Observabilidade com `@langfuse/browser` (rastreamento hierárquico, latência, custos e tokens).
  * Suporte a processamento local via WebGPU (Transformers.js Whisper) e fallback para nuvem (Gemini 2.0 Flash).
* **Suíte de Testes Contínuos (Evals):** Pipeline de testes com golden datasets reais e asserções via Promptfoo e Vitest.

### 2.2 Fora do Escopo (Out-of-Scope)
* Quebra de DRM com criptografia Widevine L1/L3 (Netflix, Disney+, Spotify).
* Hospedagem de instâncias públicas de proxy centralizado (o produto opera estritamente sob o modelo *In-Session Client-Side*).
* Software de pintura raster complexa do zero (o Canvas do Artista é focado em moodboard, anotações e composição de referências, não em substituir o Photoshop/Figma).

---

## 3. Requisitos Funcionais por Perfil

```
                                ┌───────────────────────────────────────────────┐
                                │             PERFIS DE TRABALHO                │
                                └───────────────────────┬───────────────────────┘
                                                        │
          ┌────────────────────┬────────────────────────┼────────────────────────┬────────────────────┐
          ▼                    ▼                        ▼                        ▼                    ▼
     [1. USUÁRIO]         [2. BUSCA/OSINT]         [3. DEV & FRONT-END]     [4. ARTISTA/DESIGN]   [GLOBAL ⌘K]
          │                    │                        │                        │                    │
    • Batch Zip assínc.  • Metabusca Reversa      • SVGO Cleaner inline    • Paleta HEX/HSL      • Command Palette
    • pHash deduplication• Hash SHA-256 forense   • CSS -> Tailwind v4     • Midjourney/Flux     • Shortcuts globais
    • WebP -> PNG/JPG    • Árvore de Comentários  • React JSX Export       • Moodboard Canvas    • Quick Actions
    • HLS Stream Stitch  • Coleta Schema.org      • LoRA Dataset (.txt)    • Crop Proporcional   • Troca de perfil
```

### 3.1 Perfil: Usuário Geral & Consumidor de Mídia
* **RF-USR-01 (Deduplicação Inteligente):** O extrator deve calcular o hash perceptual (pHash) de cada imagem capturada e mesclar automaticamente imagens duplicadas ou variações de avatar (tolerância Hamming distance ≤ 5).
* **RF-USR-02 (Empacotamento ZIP Sem Bloqueio):** Lotes de qualquer tamanho devem ser compactados em segundo plano via `JSZip` dentro de um *Offscreen Document*, emitindo progresso percentual contínuo sem congelar a interface.
* **RF-USR-03 (Conversão WebP Sob Demanda):** O usuário pode marcar a opção "Converter WebP para PNG/JPG no download" com um único clique.
* **RF-USR-04 (Sniffer & Player HLS):** Interceptar manifestos `.m3u8` em redes sociais, concatenar os segmentos de áudio e vídeo na memória e permitir tanto o download em MP4 quanto a reprodução em Picture-in-Picture (PiP).

### 3.2 Perfil: Busca, Pesquisa & Investigação Forense (OSINT)
* **RF-SRC-01 (Hash Criptográfico de Custódia):** Calcular e exibir em tempo real o hash SHA-256 de cada ativo para garantir integridade e valor probatório forense.
* **RF-SRC-02 (Metabusca Reversa Integrada):** Disparar busca de imagem por similaridade visual (Google Lens, TinEye, Yandex, Bing) em janela flutuante interna ou abas sincronizadas.
* **RF-SRC-03 (Árvore de Comentários Estruturada):** Em páginas de postagens (Reddit, X, Instagram), extrair as discussões aninhadas em árvore hierárquica preservando autor, timestamp UTC, contagem de votos e exportando em Markdown estruturado ou JSON.
* **RF-SRC-04 (Coletor de Dados Estruturados):** Extrair blocos `ld+json`, OpenGraph e microdados da página, gerando dossiê com título canônico, data de publicação, autor e licença de uso.

### 3.3 Perfil: Desenvolvedor Front-end & Engenheiro de IA
* **RF-DEV-01 (Otimizador de Vetores SVGO):** Identificar tags `<svg>` no DOM, remover atributos de softwares visuais (Figma, Sketch, Illustrator), normalizar `viewBox` e fornecer botões de cópia rápida: "Copiar SVG Limpo", "Copiar Componente React (JSX)" e "Exportar PNG 2x/4x".
* **RF-DEV-02 (Inspetor CSS -> Tailwind CSS v4):** Capturar os estilos computados reais do elemento pai e filho (`getComputedStyle`), mapeando cores para paleta Tailwind, espaçamentos para escala `rem`, bordas, sombras e flexbox/grid.
* **RF-DEV-03 (Dataset Curador para IA/LoRA):** Ao selecionar um lote de imagens para treinamento de modelos generativos (Flux, Stable Diffusion), permitir gerar arquivos de legenda pareados (`imagem_01.jpg` + `imagem_01.txt`) contendo tags descritivas geradas pela IA multimodal.
* **RF-DEV-04 (Snippets de Código & Data URI):** Copiar ativos como `data:image/svg+xml;base64,...`, snippet `fetch()` com cabeçalhos de autorização da sessão ou tag HTML otimizada com `<picture>` e `srcset`.

### 3.4 Perfil: Artista Visual, Concept Artist & Designer
* **RF-ART-01 (Extração de Paleta Cromática):** Analisar a imagem e extrair os 5 tons dominantes em códigos HEX e HSL, com botão de cópia de clique único e exportação da paleta em formato ASE (Adobe Swatch Exchange) ou CSS Variables.
* **RF-ART-02 (Engenharia Reversa Visual: Image-to-Prompt):** Gerar prompts estruturados através de modelos multimodais:
  * *Preset Midjourney v6:* Análise de iluminação, enquadramento, lente fotográfica, estilo artístico e sufixos de parâmetros (`--ar 16:9 --v 6.0 --style raw`).
  * *Preset Flux.1:* Linguagem natural rica, detalhamento de textura e atmosfera cinematográfica.
* **RF-ART-03 (Canvas de Referências / Moodboard):** Espaço livre para posicionar imagens de referência lado a lado, redimensionar, rotacionar e exportar o quadro compilado (estilo PureRef leve no navegador).
* **RF-ART-04 (Filtro por Proporção & Canal Alfa):** Filtragem instantânea por aspecto: Quadrado (`1:1`), Retrato (`9:16`, `4:5`) e Paisagem (`16:9`), além de filtro exclusivo para imagens com fundo transparente real (PNG/WebP com canal alfa).

---

## 4. Requisitos Não-Funcionais (Performance, Arquitetura & Segurança)

### 4.1 Arquitetura Manifest V3 & Resiliência
* **RNF-01 (Offscreen Processing):** Toda manipulação de buffers pesados (`ArrayBuffer`, `JSZip`, descompressão de áudio) deve obrigatoriamente rodar em um *Offscreen Document*, mantendo a thread da página a 60 FPS ininterruptos (tempo de frame < 16.6ms).
* **RNF-02 (Zero Telemetria Não-Autorizada):** Nenhum dado de navegação, URL visitada ou mídia extraída deve ser transmitido para servidores de terceiros sem ação explícita do usuário. A arquitetura é estritamente *Local-First*.
* **RNF-03 (Isolamento de Estilos via Shadow DOM):** O painel flutuante da extensão e seus elementos em tela devem ser injetados em um Shadow Root fechado (`mode: 'closed'`), impedindo vazamento de CSS da página hospedeira ou quebras no layout nativo do site.

### 4.2 Padrões Industriais de IA & LLMOps
* **RNF-04 (Structured Outputs Obrigatórios):** Todas as chamadas ao Gemini API devem usar `responseSchema` com tipos primitivos e enums bem definidos, rejeitando texto livre não-estruturado para evitar quebras de parsing no front-end.
* **RNF-05 (Observabilidade com Langfuse):** Implementar rastreamento com `@langfuse/browser` utilizando chaves públicas seguras no cliente para registrar:
  * Latência de inferência (p50, p95).
  * Consumo de tokens de entrada e saída.
  * Taxa de sucesso/erro por endpoint multimodal.
  * Avaliações de qualidade geradas por usuários (score binário 👍/👎 nos prompts gerados).
* **RNF-06 (Estratégia Híbrida WebGPU/Cloud):**
  * Para transcrição de áudio e embeddings visuais: priorizar execução local no hardware do usuário via `Transformers.js v3` (`device: 'webgpu'`).
  * Fallback automático para Gemini 2.0 Flash quando o navegador não suportar WebGPU ou para análises visuais de alta complexidade.

---

## 5. Critérios de Aceite & Validação Científica (Testáveis)

| ID | Cenário / Requisito | Critério de Aceite (Testável) | Métrica / Tolerância |
| :--- | :--- | :--- | :--- |
| **CA-01** | Extração de Lote com 300 imagens em SPA | Todas as imagens válidas capturadas; nenhuma travamento na aba; download via ZIP concluído. | Tempo de ZIP < 4.5s; perda de frames = 0. |
| **CA-02** | Captura de Vídeo HLS Fragmentado | Manifesto interceptado, chunks baixados em memória e arquivo `.mp4` com áudio e vídeo sincronizados gerado. | Taxa de reprodução correta; áudio desfasado = 0ms. |
| **CA-03** | Extração e Otimização de SVG | O SVG extraído deve passar na validação do parser XML, conter atributo `viewBox` válido e ter seu peso reduzido pelo SVGO. | Redução de bytes ≥ 25%; integridade vetorial mantida. |
| **CA-04** | Prompt Reverso Multimodal (IA) | Retorno em JSON estrito com campos `midjourney`, `flux`, `lighting`, `palette` e `keywords`. | Taxa de erro de esquema = 0%; latência p95 < 2.0s. |
| **CA-05** | Deduplicação por pHash | Imagens com variações de dimensão da mesma foto ou avatares idênticos devem ser agrupadas como 1 ativo. | Precisão de agrupamento ≥ 98%; falsos positivos < 1%. |
| **CA-06** | Usabilidade & Densidade (SUS Score) | Teste de usabilidade com usuários de perfis reais (Devs, Artistas, Pesquisadores). | System Usability Scale (SUS) ≥ 85/100. |

---

## 6. Plano de Riscos e Mitigações

| Risco Identificado | Severidade | Probabilidade | Estratégia de Mitigação |
| :--- | :--- | :--- | :--- |
| **Terminação Abrupta de Service Worker no Chrome MV3** | Alta | Média | Utilização do protocolo `chrome.offscreen.createDocument` para manter a conexão de porta viva (`Port.keepAlive`) durante operações assíncronas longas. |
| **Esgotamento de Memória RAM em Lotes Gigantes (>500MB)** | Alta | Média | Utilização de streaming de gravação direta em disco via `StreamSaver.js` e descarte imediato de chunks processados do garbage collector. |
| **Bloqueio de CORS em CDNs de Imagens** | Média | Alta | Utilização do contexto de privilégio da extensão (`chrome.tabs` e background fetch) que contorna restrições de CORS padrão da página web comum. |
| **Custo de API de IA em Alto Volume** | Média | Alta | Aceleração local via WebGPU (zero custo) para tarefas frequentes e cache de embeddings locais via IndexedDB para evitar reanálise de imagens idênticas. |

---

## 7. Arquitetura Consolidada de UX & Redesign

### 7.1 Eliminação de Duplicidades (Consolidação de Modais)
* **Estado Legado Problemático:** A aplicação possuía 6 modais distintos (`ArtStudioModal`, `ArtConverterModal`, `FaceScenarioModal`, `DevToolsPanel`, `ReverseSearchModal`, `KnowledgeQuotesModal`) declarados repetidamente no `LiveSimulator.tsx`, `LightboxModal.tsx` e `NexusExtractorDock.tsx`.
* **Novo Padrão Arquitetural Unificado:**
  * **Unified Inspector Sheet:** Um único painel lateral retrátil que se adapta dinamicamente ao perfil ativo (Dev, Artista, Busca, Usuário), eliminando múltiplos overlays e modais z-index conflitantes.
  * **Command Palette (⌘K / Ctrl+K):** Acesso universal e sem mouse a todas as operações (ex: `⌘K -> Copiar SVG`, `⌘K -> Gerar Prompt Flux`, `⌘K -> ZIP Selecionados`).
  * **Unified Lightbox com Toolbar Contextual:** O Lightbox torna-se o visualizador único de alta definição, consumindo as mesmas ações do Inspector sem renderizar instâncias duplicadas de modais.

### 7.2 Fluidez de Interação & Arraste/Resize Zero-Latency
* **Supressão de Transições Concorrentes:** Supressão dinâmica de classes de transição (`transition-none select-none`) durante operações ativas de arraste e redimensionamento, eliminando a latência de 200ms e os travamentos de renderização (rubber-banding).
* **Redimensionamento Livre Multi-Direcional:** Grips ergonômicos na borda inferior (`s-resize`), lateral direita (`e-resize`) e canto inferior direito (`se-resize`), com limites mínimos de segurança (320x400) e cálculo sem inversão de eixos.
* **Comunicação Segura Host-Iframe:** Encaminhamento de eventos de ponteiro para a página hospedeira para prevenir perda de foco ou travamento do ponteiro sobre iframes.

### 7.3 Inicialização Sob Demanda (Não Intrusiva) & Menu Popup Redesenhado
* **Dormência por Padrão:** A extensão inicia com `isDockOpen = false` e contêiner oculto (`display: none !important;`) em todas as páginas e abas, respeitando a navegação do usuário.
* **Ativação Explícita Multi-Canal:** Disparada unicamente sob intenção do usuário via atalho global `Alt + X` (`Option + X`), clique no ícone da extensão ou seleção nos modos do menu popup.
* **Menu Popup Moderno & Dark Theme:** Layout inspirado em interfaces de ponta com seletor de perfil, toggle PRO visual, seletores estilizados de mídia e deduplicação, CTA primário fúcsia com micro-animações, grid 2x2 de ações rápidas (Sniper, Deep Miner, Video Reactor, Foco) e rodapé utilitário.

### 7.4 Tecnologia Multimídia: Video Reactor HUD (Benchmark Language Reactor)
* **Navegação Quadro a Quadro (-1f / +1f):** Micro-passos de 1 frame (1/30s) para inspeção cirúrgica de cenas e frames de vídeo.
* **Amplificador Web Audio API (Até 300% Boost):** Conexão via `AudioContext` e `GainNode` para superar o limite de 100% de volume do navegador sem distorção em redes sociais.
* **Captura Limpa de Frame (Screenshot em Alta Resolução):** Snapshot nativo via Canvas direto da fonte de vídeo em PNG limpo sem marcas d'água ou overlays da interface.
* **HUD Flutuante Injetado Diretamente nos Vídeos da Web:** Monitoramento do DOM em sites como YouTube, Facebook, Reddit e plataformas de vídeo, anexando controles no hover com acesso rápido a -1f/+1f, velocidade cíclica, áudio boost 300% e PiP.

