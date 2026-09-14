# 13 — Auditoria critica: busca, servicos de IA, dossie e extensao

Data: 2026-09-14 · Branch: `audit/baseline` · Commits: `939ed59` (snapshot antes da correcao), `e3fcbbf` (correcoes)

## 1. Por que "nada funcionava"

A causa raiz nao era um bug isolado. Era um padrao: **toda falha era mascarada por dados plausiveis inventados e reportada como sucesso**. Por isso as auditorias anteriores (relatorios 01-12 e o walkthrough do Antigravity) concluiram "ondas 1-6 concluidas" enquanto o usuario via o dossie falhar em sites reais.

| # | Defeito | Evidencia (antes) | Efeito visivel |
|---|---|---|---|
| D1 | Chave Gemini nunca carregada | `dotenv.config()` le so `.env`; README mandava `.env.local`; nao existia nenhum dos dois | Toda rota de IA caia no fallback |
| D2 | Fallbacks fabricados com `success:true` | `server.ts` `generateHeuristicData`, `generateHeuristicDeepDossier`; `liveOsintHarvester.ts` (percentuais, publicos, 2 comentarios); `NexusUnifiedDossierModal.tsx:184-335`; `background.js:391-501` ("Rebecca Chambers", mascotes mineiros) | Dossie "funcionava" com conteudo falso; pHash fixo `e3a89f41b2c58971` |
| D3 | Rotas de IA inexistentes | `BrowserAIProvider` chamava `/api/ai/{summarize,translate,prompt}`; servidor nao as definia | Resumo/perguntas do painel sempre 404 |
| D4 | API de IA local obsoleta | Deteccao via `window.ai.*.capabilities()`; Chrome atual expoe `LanguageModel`/`Summarizer` com `availability()` | IA local nunca detectada |
| D5 | URLs quebradas na extensao | Porta 3000 (`NexusExtractorDock.tsx:893`, servidor em 3008); URLs relativas resolvendo para `chrome-extension://` | Analise de IA e busca de conhecimento falhavam na extensao |
| D6 | Mensagem Lens desalinhada | `content.js` enviava campos no topo, `background.js` lia `payload`; resposta `data` lida como `dossierData` | Lens sempre exibia dossie heuristico local |
| D7 | Dossie perdia o alvo | `ExtensionDockApp` trocava de aba sem repassar imagem/texto do menu de contexto | "Inspecionar Dossie" abria painel vazio |
| D8 | Painel capturava a si mesmo | Fallback `captureCurrentPage()` rodava no documento do iframe | Captura trazia texto do painel |
| D9 | Extracao inventava fatos | `DossierSidePanel.tsx:348-375`: entidade/claim com confianca 0.95 e todas as claims `supported` sem evidencia | "Verificado" sem verificacao |
| D10 | Busca | `KnowledgeQuotesModal` sem `await` (Promise no estado); dock mutava `item.aiAnalysis` fora do React e gravava tags falsas; filtros de formato/resolucao prometidos e nao implementados | Busca casava tags inventadas |
| D11 | Captura em sites reais | `hostname.includes('x.com')` casava dropbox/netflix/xbox; qualquer `<video>` descartava o texto do artigo; adaptadores "casavam" sem conteudo e forcavam idioma `pt` | Conteudo errado ou vazio |
| D12 | Regressao nao commitada | `LightboxModal.tsx` perdeu Art Converter, DevTools e Asset Treatments | Tres ferramentas inacessiveis |
| D13 | Extensao ZIP invalida | `extensionCode.ts` defasado; ZIP sem `jszip`, sem PNG, sem dock; `sync-extension` sobrescrevia popup com strings velhas e gerava PNG 1x1 | Chrome recusava o pacote baixado |
| D14 | Pseudo-implementacoes | `/api/dossier/vectorize` = hash da string da URL + paleta fixa; transcricao WebGPU = texto fixo; latencia 380 ms e "~850 tok" fixos | Metricas falsas |
| D15 | Testes cegos | `npm test` nao rodava `tests/*.test.ts`; nenhum teste de provedor, rotas, mensagens ou hosts | 47/47 verdes com o produto quebrado |
| D16 | Seguranca | `postMessage` aceito de qualquer origem; `postToDock(..., '*')`; conteudo do servidor interpolado sem escape no painel Lens | Pagina host podia forjar comandos/ler capturas |

Inconsistencia em evidencia anterior: `audit/evidence/dossie_real_biblioteca_nacional.md` rotula como "SHA-256" um hash de 32 caracteres hexadecimais (tamanho de MD5), com confiancas 95-100% e duas afirmacoes citando o mesmo paragrafo. Nao deve ser usado como prova de funcionamento.

## 2. O que foi corrigido

- **Servidor** (`server.ts`, `liveOsintHarvester.ts`): carrega `.env.local`/`.env`; novas rotas `/api/ai/summarize|translate|prompt`; sem IA → HTTP 503 `{code:"AI_UNAVAILABLE"|"AI_ERROR", reason}`; `/api/ai-analyze` recusa analisar sem os pixels (422) em vez de adivinhar pela URL; dossie = evidencias reais (pagina de origem, Wikipedia, fontes raspadas) + inferencia Gemini marcada `origin:"ai-inference"`; lista `unavailable[]` com motivo; `vectorize` com SHA-256 dos bytes; Wikipedia distingue "sem resultado" de "inacessivel"; raspagem nao transforma paragrafos em "comentarios" nem inventa upvotes; CORS restrito a `chrome-extension://` e localhost.
- **Cliente de IA** (`BrowserAIProvider.ts`, `nativeBrowserApis.ts`, `apiBase.ts`): API atual com `availability()`, `initialPrompts`, `responseConstraint`, `AbortSignal` (Cancelar funciona); legado `window.ai` mantido; `AutoAIProvider` (local → servidor) com erro explicito quando nenhum esta disponivel; "Somente IA local" realmente bloqueia o servidor; URL absoluta do servidor dentro da extensao.
- **Dossie**: modal sem fallback fabricado, com estado de erro e "Tentar novamente", latencia/tokens medidos, limitacoes listadas; painel lateral liga afirmacoes a trechos literais (`supported` so com evidencia), nao captura o proprio painel, recebe texto/imagem do menu de contexto.
- **Extensao** (`background.js`, `content.js`): Lens alinhado e sem heuristica falsa; `matchesHost`; `postMessage` so do iframe do dock e com origem da extensao; fila ate `NEXUS_DOCK_MOUNTED`; menu Lens recriado no startup; escape de HTML no painel Lens.
- **Captura** (`socialAndMediaPlatformAdapters.ts`, `pageContentExtractor.ts`): `<video>` so complementa texto curto; adaptadores sem conteudo retornam `null`; idioma de `<html lang>`.
- **UI/Busca**: Lightbox restaurado; citacoes com `await` e estado vazio explicito; analise de IA do dock em estado React com erro real e badge com a fonte real; busca por tipo, extensao, `LxA` e faixa de resolucao; transcricao falsa desativada; `SearchModule.tsx` e `AiAnalysisModal.tsx` (orfaos) removidos; textos de bookmarklet corrigidos.
- **Empacotamento**: `extension/` e a fonte unica; ZIP montado dos arquivos reais; PNGs reais 16/48/128; `extensionCode.ts` removido.

## 3. Verificacao executada

Ambiente: Windows 11, Node, servidor local **sem GEMINI_API_KEY**, Chromium 1234 (Playwright) com a extensao carregada, headless, deslogado.

| Verificacao | Resultado |
|---|---|
| `tsc --noEmit` | 0 erros |
| `npm test` (4 suites) | 47 + 18 + 52 + 57 = **174 passaram, 0 falharam** |
| `/api/health` | `aiEnabled:false` |
| `/api/ai/prompt`, `/api/ai/summarize`, `/api/ai-analyze` | HTTP 503 `AI_UNAVAILABLE` com motivo |
| `/api/dossier/vectorize` (Example.jpg, Wikimedia) | SHA-256 real de 9022 bytes; pHash/paleta em `unavailable` |
| `/api/dossier/generate` ("Biblioteca Nacional do Brasil") | Entidade da Wikipedia rotulada "nao confirmado visualmente"; 0 comentarios; `aiUsed:false` |
| Preflight CORS `chrome-extension://` | 204 com cabecalhos corretos |
| Web app `http://localhost:3008` | HTTP 200, todas as secoes; console: erro de WebSocket do HMR do Vite (so dev) e 1 recurso 404 nao identificado |

E2E `npm run test:e2e` (`tests/e2e/extension-real-sites.mjs`, resultados em `audit/evidence/e2e/results.json` + screenshots):

| Site | Dock | Midias (badge) | Captura do dossie | Resumo sem chave |
|---|---|---|---|---|
| pt.wikipedia.org (Biblioteca Nacional) | injetado | 30 | 105 paragrafos do artigo | erro explicito: "Local: unavailable. Servidor: sem GEMINI_API_KEY" |
| youtube.com ("Me at the zoo") | injetado | 25 | 5 paragrafos (titulo, canal, data, player, descricao servida no momento) | erro explicito |
| br.pinterest.com/ideas | injetado | 18 | 1 paragrafo (pagina com pouco texto) | erro explicito |
| reddit.com/r/EarthPorn | injetado | 1 | **fraca**: Reddit serviu desafio anti-bot (`js_challenge`); captura so "Titulo do Topico: Pagina sem titulo" | erro explicito |
| x.com/NASA | **nao testado**: `ERR_HTTP_RESPONSE_CODE_FAILURE` para navegador headless deslogado | — | — | — |

Populacao: 5 URLs publicas, 1 execucao, headless, sem login, sem chave de IA. Nao generaliza para sites logados nem para o fluxo com IA ativa.

## 4. O que continua sem funcionar ou sem prova

1. **IA com chave nao foi testada ponta a ponta** (nenhuma chave disponivel na sessao). Com `GEMINI_API_KEY` em `.env.local`, as rotas chamam `gemini-2.5-flash` via `@google/genai`; a disponibilidade do modelo para a chave nao foi verificada.
2. **IA local do navegador** retornou `unavailable` no Chromium do Playwright. Em Chrome estavel com Gemini Nano baixado o caminho existe, mas nao foi exercitado.
3. **Sites logados** (Facebook, Instagram, OnlyFans, X, sites adultos) nao foram testados — ver checklist abaixo.
4. **Reddit**: quando o site serve desafio anti-bot, o adaptador ainda gera um titulo placeholder ("Pagina sem titulo") em vez de declarar captura vazia.
5. **pHash e paleta no servidor** nao existem (nao ha decodificador de imagem instalado). O pHash do navegador (`computePHashFromCanvas`) existe no front e nao foi auditado aqui.
6. **Transcricao (Whisper WebGPU)** nao implementada; botao desativado.
7. **Dossie de imagem pelo menu de contexto e painel Lens** foram corrigidos no codigo mas nao exercitados no E2E (menu de contexto nao e acionavel pelo Playwright).
8. **Botao "Baixar Extensao" (ZIP)** nao foi clicado em navegador.
9. **Criterios CA-01..06 do SPEC** (ZIP 300 imagens < 4,5 s, HLS→MP4, SVGO ≥ 25%, p95 < 2 s, pHash ≥ 98%, SUS ≥ 85) continuam **nao medidos**. O pedido de benchmark com "milhares de casos" de Kaggle/HuggingFace nao existe no repositorio.
10. `extension/assets/dock.js` tem 1,25 MB (sem code-splitting).
11. Chave Gemini digitada no modal fica em `localStorage` (aviso exibido na UI).

## 5. Checklist manual (sites logados)

Pre-requisitos: `npm run dev` com `.env.local`; `npm run build:extension`; carregar `extension/` em `chrome://extensions`.

Para cada site — Facebook (feed e post), Instagram (post e reel), X (post com imagem), OnlyFans (perfil), um site adulto de video, YouTube (video), Pinterest (pin):

- [ ] Alt+X abre o dock; badge mostra numero de midias > 0
- [ ] Aba Dossie → Capturar Pagina: toast "capturado com sucesso (N paragrafos)"; na aba Capturar, a previa e texto do site (nao do painel)
- [ ] Entender → Gerar Resumo: resumo coerente com a pagina, ou erro com motivo (nunca texto generico)
- [ ] Extrair → afirmacoes marcadas "Trecho localizado na fonte" apenas quando o trecho existe na pagina
- [ ] Botao direito numa imagem → "Inspecionar Dossie": abre o dossie **daquela** imagem; aba Dossie mostra "Limitacoes" coerentes
- [ ] Alt+S (Lens) numa regiao: painel mostra dados do servidor ou erro com codigo; nenhum nome/data inventado
- [ ] Anotar: URL, o que falhou, screenshot em `audit/evidence/manual/`
