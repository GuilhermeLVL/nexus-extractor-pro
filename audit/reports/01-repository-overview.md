# 01. Visão Geral do Repositório (Repository Overview)

**Projeto:** Nexus Extractor Pro  
**Data da Auditoria:** 13 de Setembro de 2026  
**Auditor:** Equipe Multidisciplinar Autônoma (Arquitetura, Frontend, Backend, QA, UX/UI, Acessibilidade, Observabilidade, Segurança)  
**Branch de Auditoria:** `audit/baseline`  
**Commit de Referência:** `6bd1074`  
**Status da Auditoria:** Fase 1 — Descoberta Completa  

---

## 1. Visão Geral da Arquitetura

O **Nexus Extractor Pro** é concebido como uma **Estação de Trabalho Local-First de Mineração e Curadoria de Mídias e Ativos Web**, projetada para substituir ferramentas legadas e contornar restrições do Google Chrome Manifest V3 (MV3).

O repositório apresenta uma **arquitetura dual (Híbrida Web/Extensão)** composta por:

1. **Aplicação Web / Simulador Interativo (`src/`):**
   * Single Page Application (SPA) desenvolvida em **React 19** e **Vite 6**.
   * Contém landing page de conversão e um laboratório vivo (`LiveSimulator.tsx`) que simula 6 ambientes web complexos (Pulse Social, E-commerce, Portfolio, ArtStation, Notícias e Lab Forense).
   * O simulador renderiza o componente central da interface da extensão: `NexusExtractorDock.tsx`.

2. **Extensão de Navegador Manifest V3 (`extension/` e `src/extension/`):**
   * **Service Worker (`background.js`):** Interceptação de manifestos HLS (`.m3u8`), download via API nativa do Chrome e gerenciamento de documentos offscreen.
   * **Content Script (`content.js`):** Script de injeção em `<all_urls>` (3.280 linhas) com detectores de DOM (imagens, vídeos, blobs, SVGs, canvas), modo sniper, atalhos de teclado (`Alt + X`, `Alt + S`) e injeção do contêiner flutuante com iframe.
   * **React Dock App (`src/extension/ExtensionDockApp.tsx`):** Aplicação React compilada separadamente via `vite.extension.config.ts` para gerar `extension/assets/dock.js` e `extension/assets/dock.css`, rodando dentro de `dock.html`.
   * **Offscreen Document (`offscreen.html` e `offscreen.js`):** Processamento assíncrono em segundo plano para geração de ZIPs (`JSZip`) e processamento de mídia sem bloquear a thread principal da página hospedeira.
   * **Menu Popup (`popup.html` e `popup.js`):** Interface compacta para acionamento de modos, seleção de perfis de usuário e disparo do extrator.

3. **Backend / Servidor de Suporte (`server.ts`):**
   * Servidor Express 4 executado em TypeScript via `tsx` na porta 3008.
   * Integração com **Google Gemini 2.0 / 2.4** via `@google/genai` para análise de visão multimodal, engenharia reversa de prompts (Midjourney/Flux) e extração de paletas.
   * Proxy de mídias (`/api/proxy-media`) para contorno de CORS em downloads e inspeção de imagens do simulador.
   * Endpoints de Dossiê OSINT (`/api/dossier/generate`, `/api/dossier/scrape-sources`, `/api/osint/search-knowledge`) que mineram dados de fontes abertas como Wikipedia e Crossref.

---

## 2. Tecnologias e Dependências Identificadas

### 2.1 Frontend & UI
* **React 19.0.1** e **React DOM 19.0.1**: Versão mais recente do React.
* **Vite 6.2.3** com `@vitejs/plugin-react 5.0.4`.
* **Tailwind CSS 4.1.14** com `@tailwindcss/vite` e `autoprefixer 10.4.21`.
* **Lucide React 0.546.0**: Biblioteca de ícones (mais de 40 ícones distintos em uso).
* **Motion 12.23.24**: Animações fluidas e micro-interações.
* **Three.js 0.186.0**: Biblioteca gráfica 3D (responsável por peso substancial no bundle).

### 2.2 Processamento de Mídia & Streaming
* **JSZip 3.10.2**: Compactação assíncrona de lotes em memória local.
* **Hls.js 1.7.2**: Decodificação e reprodução de streams adaptativos HTTP Live Streaming (`.m3u8`).
* **Canvas 2D Context API**: Cálculo de pHash perceptual (DCT), extração cromática (RGB/HSL) e recortes biométricos.

### 2.3 Backend & Inteligência Artificial
* **Express 4.21.2**: Framework HTTP backend.
* **@google/genai 2.4.0**: SDK oficial do Gemini para visão multimodal.
* **dotenv 17.2.3**: Gerenciamento de variáveis de ambiente.

### 2.4 Ferramental de Desenvolvimento e Testes
* **TypeScript 5.8.2** com tipagem estrita no `tsconfig.json`.
* **tsx 4.21.0**: Executor TypeScript de alta performance.
* **esbuild 0.25.0**: Empacotador de produção para `server.ts`.

---

## 3. Mapa Detalhado de Pastas

```text
nexus-extractor-pro/
├── audit/                             # Diretório oficial da auditoria (novo)
│   ├── decisions/                     # Registros de decisões de arquitetura e produto
│   ├── evidence/                      # Registros de linha de base e telemetria
│   ├── findings/                      # Achados categorizados por severidade
│   ├── flows/                         # Mapeamento e validação de jornadas completas
│   ├── inventory/                     # Matrizes de inventário e rastreabilidade
│   ├── reports/                       # Relatórios executivos e técnicos
│   ├── screenshots/                   # Capturas de tela e evidências visuais
│   └── tests/                         # Testes automatizados criados pela auditoria
├── dist/                              # Artefatos compilados da aplicação web e servidor
├── extension/                         # Extensão Chrome Manifest V3 Unpacked
│   ├── assets/                        # Dock React compilado (dock.js, dock.css)
│   ├── icons/                         # Ícones (16, 48, 128 em SVG e PNG)
│   ├── background.js                  # Service Worker MV3 (17.9 KB)
│   ├── content.js                     # Content script injetado nas páginas (135.2 KB)
│   ├── dock.html                      # Contêiner HTML do Dock React
│   ├── jszip.min.js                   # Biblioteca JSZip para empacotamento offline
│   ├── manifest.json                  # Manifesto MV3 com permissões
│   ├── offscreen.html / offscreen.js  # Processamento offscreen sem travar a página
│   ├── popup.html / popup.js          # Menu de ação rápida da extensão
│   └── styles.css                     # Estilos isolados para badges e HUDs
├── openspec/                          # Especificações e deltas históricos (OpenSpec)
│   ├── changes/                       # Mudanças propostas e arquivadas
│   └── specs/                         # 10 especificações de produto e engenharia
├── public/                            # Ativos estáticos públicos
├── scripts/                           # Scripts de build, validação e benchmark
│   ├── eval-ai-pipeline.ts            # Avaliação de qualidade do pipeline multimodal
│   ├── eval-comprehensive-audit.ts    # Auditoria geral de regras
│   ├── eval-dossier-statistical.ts    # Avaliação estatística de dossiês
│   ├── eval-massive-stress-benchmark.ts # Benchmark de carga massiva
│   ├── eval-osint-provenance.ts       # Validação de proveniência OSINT
│   ├── eval-sota-stress-benchmark.ts  # Benchmark de estresse SOTA
│   ├── run-unit-tests.ts              # Suíte principal de testes unitários (45 testes)
│   └── sync-extension.ts              # Sincronizador de código da extensão
├── src/                               # Código-fonte principal da aplicação
│   ├── components/                    # 34 componentes React
│   ├── context/                       # Contexto global (ThemeContext.tsx)
│   ├── data/                          # Dados estáticos, sites simulados e código-fonte
│   ├── extension/                     # Aplicação React Dock interna da extensão
│   ├── services/                      # Serviços de IA, OSINT, telemetria e conhecimento
│   ├── utils/                         # Motores forenses, biometria e similaridade
│   ├── App.tsx                        # Componente raiz da Landing Page
│   ├── main.tsx                       # Ponto de entrada Vite
│   ├── index.css                      # Configuração Tailwind v4
│   └── types.ts                       # Definições completas de tipos TypeScript
├── tests/                             # Datasets de teste e fixtures
│   └── datasets/                      # Datasets JSON (Golden, Large-Scale, Massive)
├── server.ts                          # Servidor Express com APIs e Vite middleware
├── SPEC.md                            # Especificação Mestra do Produto (v8.0)
├── DOSSIE_INTELIGENCIA_PRODUTO.md     # Estudo de mercado e personas
└── package.json                       # Metadados do projeto e scripts npm
```

---

## 4. Principais Riscos Identificados

### 4.1 Risco Arquitetural P0: Componentes Hiper-Monolíticos
* **`NexusExtractorDock.tsx` (2.711 linhas):** Agrupa simultaneamente controle de janelas flutuantes, redimensionamento por mouse, 3 modos de visualização (Galeria, Feed, Tabela), 4 perfis de trabalho, dezenas de filtros de mídia, player HLS customizado com controle de volume Web Audio, geração de ZIP em memória, exportações CSV/JSON e instância de 8 modais filhos.
* **`content.js` (3.280 linhas):** Monólito em JavaScript puro que executa varredura profunda de DOM, interceptação de rede, injeção de iframes, cálculos de layout e overlays em um único escopo de execução.
* **Impacto:** Dificuldade extrema de manutenção, risco altíssimo de regressão em qualquer edição pontual e vazamento de estados.

### 4.2 Risco de UX e Conflito de Estado P1: Modais e Painéis Duplicados
* Embora a especificação (`SPEC.md` §7.1) tenha determinado a consolidação de modais em um **Unified Inspector Sheet**, a base de código ainda mantém ativos e montados simultaneamente:
  * `NexusUnifiedDossierModal.tsx` montado em 3 arquivos (`LiveSimulator.tsx`, `NexusExtractorDock.tsx`, `LightboxModal.tsx`).
  * `ArtStudioModal.tsx` montado em 3 arquivos (`LiveSimulator.tsx`, `NexusExtractorDock.tsx`, `ExtensionDockApp.tsx`).
  * `DevToolsPanel.tsx`, `ArtConverterModal.tsx` e `AssetTreatmentsModal.tsx` montados simultaneamente no Dock e no Lightbox.
* **Impacto:** Quando o usuário clica em botões de análise ou ferramentas avançadas, instâncias concorrentes podem ser acionadas, travando z-index, duplicando requisições ou impedindo o fechamento por teclado (tecla Escape).

### 4.3 Risco de Integridade Funcional P1: Recursos Simulados Apresentados como Reais
1. **Endpoint `/api/dossier/vectorize`:** A resposta da API declara retornar um *"Vetor de 64 bits baseado em DCT conforme benchmark DISC21 (Meta AI)"*, mas o código real faz um laço iterando sobre os caracteres da URL (`imageUrl.charCodeAt(i) * 31`) e entrega uma paleta de cores estática hardcoded (`["#1e293b", "#0ea5e9", "#f8fafc", "#64748b"]`).
2. **Motor WebGPU (`webGpuEngine.ts`):** Apresenta método `transcribeAudio` que executa um `setTimeout(resolve, 800)` e retorna uma string fixa (*"Áudio transcrito localmente via acelerador neural WebGPU..."*), sem qualquer chamada real a modelos Whisper ou Transformers.js.
3. **Módulo de Reconhecimento Facial (`faceDetectionEngine.ts`):** Contém 471 linhas com algoritmos de biometria e detecção facial em canvas, porém **não é importado por nenhum arquivo da aplicação**.
4. **Desvio de Escopo (Filosofia & Citações ABNT):** Presença de `quoteKnowledgeService.ts` e `semanticSimilarity.ts` com base de dados de Sêneca, Marco Aurélio e Nietzsche, consumindo grande parte dos testes unitários e benchmarks estatísticos, gerando confusão de posicionamento frente ao produto real (extrator de mídias).

### 4.4 Risco de Código Morto / Componentes Órfãos P2
Os seguintes componentes foram desenvolvidos e existem em `src/components/`, mas não são importados em `App.tsx` nem utilizados em nenhum fluxo visível:
* `FAQSection.tsx` (6.8 KB)
* `FeaturesSection.tsx` (11.4 KB)
* `HowItWorksSection.tsx` (8.5 KB)
* `PracticalExamplesSection.tsx` (13.3 KB)
* `UseCasesSection.tsx` (11.2 KB)
* `WhatIsSection.tsx` (10.1 KB)
* `BrainstormSection.tsx` (13.8 KB)
* `SearchModule.tsx` (importado em `NexusExtractorDock`, mas nunca renderizado no JSX)

### 4.5 Risco de Performance P2: Bundle Monolítico
* O arquivo JavaScript compilado principal tem **1.45 MB**, violando as recomendações do Vite/Rollup (>500 kB).
* A biblioteca Three.js (0.186.0) é carregada estaticamente na página inicial mesmo que o usuário nunca ative experiências 3D.

---

## 5. Dependências Críticas

| Dependência | Versão | Nível de Criticidade | Justificativa |
| :--- | :--- | :--- | :--- |
| `react` / `react-dom` | 19.0.1 | Crítica | Núcleo de renderização do Simulador e do Dock da Extensão |
| `express` | 4.21.2 | Crítica | Servidor local de APIs e proxy reverso |
| `jszip` | 3.10.2 | Crítica | Compactação de mídias em lote sem bloqueio de thread |
| `hls.js` | 1.7.2 | Crítica | Decodificação de transmissões de vídeo m3u8 interceptadas |
| `@google/genai` | 2.4.0 | Condicional | Motor de visão multimodal e engenharia de prompts (requer chave) |
| `lucide-react` | 0.546.0 | Média | Sistema de iconografia de toda a interface |
| `three` | 0.186.0 | Baixa | Utilizado em efeitos pontuais; candidato a lazy loading |

---

## 6. Pontos Ainda Desconhecidos e Limitações

1. **Credencial de IA Gemini:** O arquivo `.env` não contém `GEMINI_API_KEY` configurada. As respostas de visão multimodal utilizam heurísticas locais. Para validar a integração real com Gemini 2.0 Flash, será necessário fornecer uma chave de API válida.
2. **Ambiente Real de Extensão Chrome:** O navegador automatizado testa a aplicação web hospedada em `localhost:3008`. A validação em abas externas reais de terceiros (Instagram, Pinterest, Reddit) depende da instalação manual da pasta `/extension` no Chrome via `chrome://extensions`.

---

## 7. Comandos Oficiais de Execução

* **Ambiente de Desenvolvimento Completo:**  
  ```bash
  npm run dev
  ```
  *(Inicia `tsx server.ts` na porta 3008 com Vite HMR integrado)*

* **Compilação de Produção:**  
  ```bash
  npm run build
  ```
  *(Gera `dist/index.html`, bundles de frontend e `dist/server.cjs`)*

* **Execução em Produção:**  
  ```bash
  npm run start
  ```

* **Checagem de Tipagem e Linter:**  
  ```bash
  npm run lint
  ```
  *(Executa `tsc --noEmit`)*

* **Suíte de Testes Unitários:**  
  ```bash
  npm test
  ```
  *(Executa `scripts/run-unit-tests.ts`)*

* **Compilação e Sincronização da Extensão Chrome:**  
  ```bash
  npm run build:extension
  ```
  *(Compila o React Dock via `vite.extension.config.ts` e sincroniza ativos para `/extension`)*
