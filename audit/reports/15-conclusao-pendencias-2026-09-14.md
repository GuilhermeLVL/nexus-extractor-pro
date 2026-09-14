# 15 — Conclusao das pendencias: busca por upload, IA local, bundle e criterios do SPEC

Data: 2026-09-14 · Branch: `audit/baseline` · Continua os relatorios 13 e 14.

## 1. Busca reversa por upload (TinEye, Baidu, Lenso)

**Defeito (D25):** o injetor do `content.js` lia `chrome.storage.local["nexus_pending_search"]`, mas nenhum codigo gravava essa chave; alem disso baixaria a imagem com o CORS da pagina do buscador. Nenhum buscador por upload jamais recebeu imagem — confirma a queixa registrada no historico.

**Correcao:**
- `background.js` `START_UPLOAD_REVERSE_SEARCH`: baixa a imagem no service worker (sem CORS), limita a 5 MB, grava o pedido como data URL e abre as abas.
- Injetor: insere o arquivo no `input[type=file]`, detecta pagina de verificacao anti-robo (Cloudflare) e tenta de novo apos o recarregamento, registra o resultado por buscador no storage e mostra falha explicita quando nao acha o campo.
- Botao no painel Lens (funciona tambem para recortes `data:`, que nao tem URL publica) e no modal do dossie.
- **PimEyes e FaceCheck nao sao automatizados de proposito**: sao buscadores de reconhecimento facial, e enviar automaticamente rostos capturados de qualquer site facilita identificar e perseguir pessoas. O Lenso exibe termos de consentimento (inclusive para busca facial) antes de pesquisar; a extensao nao aceita esses termos pelo usuario.

**Verificacao** (Chromium 1234 com a extensao, deslogado, imagem `Biblioteca_nacional_rio_janeiro.jpg`, 1 execucao por modo):

| Modo | TinEye | Baidu | Lenso |
|---|---|---|---|
| headless | bloqueado por verificacao Cloudflare ("Um momento…"), registrado como `blocked-by-challenge` | imagem inserida; pagina de resultados "图中可能是 巴西国家图书馆" (Biblioteca Nacional do Brasil) | bloqueado por verificacao Cloudflare |
| com janela (`HEADED=1`) | imagem inserida; **113 resultados**, "first indexed October 22, 2012" | imagem inserida; mesma identificacao | imagem inserida; site exibe consentimento obrigatorio antes de buscar |

Evidencias: `audit/evidence/e2e/upload-*.png`, `results-upload-headed.json`.

## 2. IA local do navegador (Chrome estavel 152)

Teste com o `ChromeBuiltInAIProvider` do app, servido pelo Vite, Chrome 152.0.7977.83 headless, perfil limpo:

| API | `availability()` | Execucao |
|---|---|---|
| globais `LanguageModel`, `Summarizer`, `Translator`, `LanguageDetector` | presentes; `window.ai` ausente | confirma que a deteccao antiga (`window.ai`) nunca funcionaria |
| Translator en→pt | `downloadable` | **baixou o pacote e traduziu localmente em 2,8 s**: "O dossiê mostra apenas evidências verificadas." |
| LanguageDetector | `unavailable` | app caiu na heuristica, marcada `method: "heuristic"` |
| LanguageModel (Gemini Nano) | `unavailable` | nao executado |
| Summarizer | `unavailable` | nao executado |

Limites: headless + perfil limpo; `LanguageModel`/`Summarizer` dependem do Gemini Nano (download de varios GB e requisitos de hardware) e nao foram exercitados. O download desse modelo nao foi disparado.

## 3. Tamanho do dock (code-splitting)

| | Antes | Depois |
|---|---|---|
| `assets/dock.js` (carregado ao abrir o dock) | 1.259,95 kB / gzip 369,34 kB | **342,30 kB / gzip 100,89 kB** |
| hls.js | dentro do dock.js | `chunk-hls.js` 594,87 kB, so ao tocar `.m3u8` |
| jszip | dentro do dock.js | `chunk-jszip.min.js` 97,68 kB, so no download em lote |
| Modais (Lightbox, Dossie, Inspector, ArtStudio, DevTools...) | dentro do dock.js | chunks sob demanda |

E2E completo apos a divisao e apos a inclusao de SVGO/HLS (commit `2b79fe0`, Chromium 1234 headless, deslogado, sem chave de IA): Wikipedia, Reddit, YouTube e X sem erros; Pinterest falhou por `ERR_CONNECTION_TIMED_OUT` e passou na repeticao isolada (`E2E_SITES=pinterest`, `audit/evidence/e2e/results-pinterest-retry.json`); ZIP da web app com 42 arquivos e nenhum arquivo exigido pelo manifest ausente; busca por upload em headless: Baidu recebeu a imagem, TinEye e Lenso bloqueados pela verificacao Cloudflare (com janela os tres receberam, secao 1).

## 4. Criterios de aceitacao do SPEC

| Criterio | Meta | Situacao |
|---|---|---|
| CA-01 ZIP de 300 imagens | < 4,5 s | **ATINGIDO no caminho usado pela interface** (secao 7): 774 ms (mediana, Chromium, STORE). O caminho offscreen com DEFLATE levava 5.335 ms e falhava; foi trocado para STORE |
| CA-02 HLS → MP4 | .mp4 com audio e video sincronizados, desfasagem 0 ms | **ATINGIDO nos 2 streams TS testados** (secao 8): desfasagem introduzida 0 ms; audio em playlist separada, AES/DRM e ao vivo recusados com erro explicito |
| CA-03 SVGO | >= 25% de reducao, XML/viewBox validos, integridade vetorial | **ATINGIDO por mediana** com SVGO real (secao 6): 33,7% de reducao mediana, 0 saidas invalidas, 217/221 visualmente intactos (98,2%); 64,1% dos arquivos passam em todos os criterios individualmente |
| CA-04 prompt reverso p95 | < 2 s | **Nao mensuravel nesta maquina**: exige GEMINI_API_KEY (ausente em .env, variaveis de usuario e de maquina) |
| CA-05 precisao do pHash | precisao >= 98%, falsos positivos < 1% | **ATINGIDO** (secao 9): precisao 100%, falsos positivos 0/4.360 pares (limite superior 95%: 0,07%); variantes de dimensao agrupadas em 99,89% |
| CA-06 SUS | >= 85 | **Nao mensuravel por automacao**: SUS e questionario aplicado a usuarios reais |

## 6. Otimizador SVG (RF-DEV-01 / CA-03)

**Defeitos:**
- D26 — O SPEC pede "SVGO nativo", mas o projeto nunca usou SVGO: era um conjunto de regex.
- D27 — O regex removia `xmlns:sodipodi`/`xmlns:inkscape` mantendo atributos com esses prefixos: **35 de 223 SVGs reais quebrados** (XML invalido no Chromium).
- D28 — viewBox gerado a partir do primeiro `width="\d+"` do documento (de um elemento filho), nao da raiz.
- D29 — Removia DOCTYPE de arquivos do Illustrator sem expandir entidades (`&ns_svg;`), quebrando o XML.
- D30 — `UnifiedInspectorSheet`: em falha de leitura, exibia a otimizacao de um SVG ficticio (quadrado ciano); a secao "Tailwind CSS v4 Computado" convertia estilos fixos ("simulatedStyles"), iguais para toda midia.

**Correcao:** `src/utils/svgOptimizer.ts` usa **SVGO 4.1.0** (preset-default, multipass, 3 casas; carregado sob demanda, chunk de 569 kB fora do dock inicial), com expansao de entidades e viewBox da raiz; em falha do SVGO usa o saneador regex (corrigido) e declara `engine: 'regex-fallback'` com o motivo. JSX converte `xlink:href`, atributos hifenizados e `style` em objeto. Inspector mostra motor, bytes reais e erro; Tailwind so com estilos reais (senao "Indisponivel").

**Medicao** (`npm run bench:svg-integrity`; 220 SVGs aleatorios do Wikimedia Commons + 3 icones do repo; Chromium headless; integridade = raster 256x256, diferenca media <= 2/255 e <= 1% de pixels com diferenca > 32):

| Motor | Reducao mediana | Arquivos >= 25% | Saidas invalidas | Visualmente intactos | Passam em todos os criterios |
|---|---|---|---|---|---|
| Regex original (antes) | 4% | 7% | 35 | nao medido | 4,5% |
| Regex corrigido (reserva) | 11,7% | 31,8% | 0 | 212/221 (95,9%) | 30,9% |
| **SVGO 4.1.0** | **33,7%** | **65,0%** | **0** | **217/221 (98,2%)** | **64,1%** |

Limites: 4 arquivos com diferenca visual acima do limiar no SVGO (listados em `audit/evidence/svg-integrity/results.json`); 2 originais nao renderizam no Chromium; raster em 256 px nao detecta detalhes sub-pixel.

## 7. ZIP em lote (CA-01)

Medicao em `audit/evidence/bench/` (`npm run bench:zip`): 300 imagens distintas do Wikimedia Commons (292 JPEG, 8 PNG, ate 1024 px, 108,62 MB), AMD Ryzen 5 5600, 1 aquecimento + 5 execucoes.

| Configuracao | Mediana | p95 (max de 5) | Meta < 4,5 s |
|---|---|---|---|
| Chromium, STORE (usado pelo dock) | 774 ms | 785 ms | atinge |
| Chromium, DEFLATE 6 (offscreen antigo) | 5.335 ms | 5.662 ms | falha |
| Node, STORE | 331 ms | 357 ms | atinge |

- DEFLATE reduzia so 0,35% (JPEG/PNG ja comprimidos): `extension/offscreen.js` passou a usar STORE.
- **D31:** o caminho offscreen (`OFFSCREEN_ZIP_REQUEST`) nao e chamado por nenhum codigo; o ZIP real e o do dock.
- Limites: documento offscreen real nao medido; o download das imagens nao entra no tempo (depende da rede).

## 8. HLS para MP4 (CA-02)

**Defeitos:** **D32** — nao havia conversao HLS; **D33** — o ZIP do dock salvava o **texto da playlist .m3u8 com extensao .mp4** (arquivo de video falso; confirmado com a playlist de teste da Mux: 752 bytes comecando por `#EXTM3U`).

**Implementado** (`src/utils/hlsToMp4.ts`, carregado sob demanda): playlist mestre (variante de maior banda, ignorando variantes so de audio), segmentos fMP4 (concatenacao) ou MPEG-TS (remux com **mux.js 6.3.0**), com os tempos originais preservados e o inicio reposicionado em 0 por uma base comum a todas as trilhas. Recusa com erro explicito: ao vivo, `EXT-X-KEY` (AES/DRM), `EXT-X-BYTERANGE`, audio em playlist separada, remux vazio. Usado no ZIP do dock (se falhar, grava `.txt` com o motivo em vez de um .mp4 falso) e nos botoes de download do Lightbox.

**Medicao** (`npm run bench:hls`; Chrome 152 headless, que tem codecs H.264/AAC; variante de menor banda, 6 primeiros segmentos por stream):

| Stream | Metodo | Duracao HLS / no `<video>` | Dimensoes | Trilhas | Deslocamento A/V saida / fonte | Desfasagem introduzida | Seek | Audio decodificado |
|---|---|---|---|---|---|---|---|---|
| Mux Big Buck Bunny (TS) | ts-remux | 60,00 / 60,00 s | 320x184 | video+audio | 0 / 0 ms | **0 ms** | sim | 60,00 s |
| Apple bipbop 4x3 (TS) | ts-remux | 59,86 / 60,09 s | 400x300 | video+audio | 95,78 / 95,78 ms | **0 ms** | sim | 59,86 s |
| Apple fMP4 com audio separado | — | — | — | — | — | — | — | recusado: `SEPARATE_AUDIO` (esperado) |

Bugs encontrados e corrigidos durante a medicao: (1) a menor banda do bipbop era uma variante so de audio e gerava MP4 quase vazio sem erro; (2) o remux padrao do mux.js rebaseava cada trilha separadamente e **introduzia 185,76 ms de desfasagem** — corrigido com `keepOriginalTimestamps` + `rebaseFragmentedMp4` (teste unitario com caixas MP4 sinteticas).

Limites: 2 streams TS publicos, 6 segmentos cada; videos longos, consumo de memoria (limite padrao 600 MB), fMP4 com audio multiplexado e streams de redes sociais reais nao foram medidos; audio separado, DRM e ao vivo seguem nao suportados.

## 9. Deduplicacao por pHash (CA-05)

Medicao (`npm run bench:phash`, `audit/evidence/phash/`): 872 imagens aleatorias do Wikimedia Commons (JPEG/PNG >= 256 px, miniatura 512 px; 128 falhas de download, 0 de decodificacao), pHash DCT de `src/utils/imageFingerprint.ts` calculado no Chromium; 4.360 pares positivos (5 transformacoes) e 4.360 negativos (imagens diferentes).

| Limiar Hamming <= 5 | Resultado |
|---|---|
| Precisao | **100%** (meta >= 98%) |
| Falsos positivos | **0 de 4.360 pares** (meta < 1%; limite superior de 95% pela regra de tres: 0,07%) |
| Reducao 50% (variacao de dimensao, caso do SPEC) | 99,89% agrupadas |
| JPEG qualidade 40 | 99,66% |
| Marca d'agua | 93,69% |
| Brilho +20% | 92,43% |
| **Recorte de 5% das bordas** | **5,05%** — o pHash nao tolera recorte |
| Espelhamento / rotacao 90° | 0% — fora do escopo do pHash |

A primeira execucao perdeu o contexto da pagina porque o Vite recarregou apos edicoes em `src/` (HMR); o benchmark passou a desativar o cliente HMR e a reprocessar o lote em caso de perda (0 recuperacoes na execucao valida).

Limites: imagens do Commons (nao feeds sociais, memes ou prints); transformacoes sinteticas; pares negativos amostrados; recorte, espelhamento e rotacao exigiriam outro descritor (ex.: embeddings), nao implementado.

## 5. O que so o usuario pode fazer

1. **Chave Gemini**: colocar `GEMINI_API_KEY` em `.env.local` e rodar `npm run dev`; depois `npm run test:e2e` exercita resumo, extracao e dossie com IA, e o CA-04 passa a ser mensuravel.
2. **Sites logados** (Facebook, Instagram, OnlyFans, sites adultos): seguir o checklist do relatorio 13, secao 5 — nao ha credenciais nesta sessao, e nao faria login em contas pessoais.
3. **CA-06**: aplicar o questionario SUS a pelo menos 5 usuarios.
