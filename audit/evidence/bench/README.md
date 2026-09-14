# Benchmarks de aceite CA-01, CA-02, CA-03

Data das execucoes: 2026-09-14. Maquina: AMD Ryzen 5 5600 6-Core (12 nucleos logicos), 15,9 GB RAM, Windows 11 (win32 10.0.26100 x64), Node v24.18.0. Chromium headless 151.0.7922.34 (chrome-headless-shell do ms-playwright 1234, via Playwright 1.61.0-alpha do @playwright/mcp global).

Dados brutos: `results.json` (agregado), `zip-300.json`, `hls-probe.json`, e para o CA-03 `svg-optimize-baseline-5ee5811.json` e `svg-optimize-worktree-8f4efc11.json` (mais os `svg-optimize-files-*.json`, por arquivo). Os corpora baixados ficam em `cache/`, que o git ignora.

**Nota de concorrencia.** Outros agentes trabalharam no repositorio ao mesmo tempo. (1) O commit `d865b99` (de outro agente) incluiu versoes intermediarias de `scripts/bench/**` e `audit/evidence/bench/**`. (2) Durante a medicao, `src/utils/forensicsAndProcessing.ts` foi alterado (nao commitado) em resposta ao defeito D1 abaixo. (3) `svg-optimize.json`, `svg-optimize-files.json` e a chave `CA-03` de `results.json` sem sufixo sao de uma execucao de outro agente as 12:50:19Z, contra uma versao intermediaria do otimizador que nao foi registrada; **nao sao citados aqui**. Todos os numeros deste README vem de execucoes deste benchmark com o hash do codigo medido registrado.

| CA | Meta (SPEC.md) | Resultado medido | Veredito |
| :--- | :--- | :--- | :--- |
| CA-01 | ZIP de 300 imagens < 4,5 s | Config offscreen (DEFLATE 6): Chromium mediana 5.335 ms, p95 5.662 ms; Node mediana 6.569 ms | **Falha** |
| CA-02 | HLS -> .mp4 com A/V sincronizado | Nao existe conversao no codigo | **Nao implementado** (nao medido) |
| CA-03 | XML valido + viewBox + reducao >= 25% | Otimizador de `5ee5811`: mediana 4%, 35/223 SVGs quebrados. Arvore de trabalho `8f4efc11` (nao commitada, em edicao por outro agente): mediana 12%, 0 quebrados | **Falha** nas duas versoes (mediana < 25%) |

---

## CA-01: ZIP de 300 imagens

### Metodo
- Script: `scripts/bench/zip-300.ts` (`npm run bench:zip`).
- Replica `extension/offscreen.js:21-54`: JSZip 3.10.2, pasta `nexus_export`, `generateAsync` com `compression: 'DEFLATE'` e `level: 6`.
- Para comparacao, tambem mede o ZIP do dock (`src/components/NexusExtractorDock.tsx:835-880`): pastas `imagens`/`videos` mais `nexus_manifesto.json`, com `generateAsync({ type: 'blob' })`. Sem opcao de compressao o JSZip usa STORE.
- Mede so o empacotamento (`zip.file` + `generateAsync`), com os bytes ja em memoria. Cada configuracao teve 1 aquecimento descartado e 5 execucoes.
- Em Node a entrada foi `Uint8Array` e a saida `blob` (`JSZip.support.blob = true`). Tambem foi medida a entrada base64 (`{ base64: true }`), que corresponde ao caminho `item.dataUrl` em `offscreen.js:33-36`.
- No Chromium headless foi usado o `extension/jszip.min.js` do pacote da extensao. A entrada foi `Blob`, como em `offscreen.js:41-42`, e a saida `blob`. O tempo de `FileReader.readAsDataURL` (`offscreen.js:56-60`) foi medido a parte.
- O fetch das imagens nao entra na medicao. No offscreen ele e sequencial (`offscreen.js:37-43`) e depende da rede, entao o tempo ponta a ponta sera maior.

### Populacao
- n = 300 imagens distintas (sem SHA-256 repetido): 292 JPEG e 8 PNG.
- Origem: Wikimedia Commons, `generator=random` no namespace File, `thumburl` com `iiurlwidth=1024` (imagens menores vem no tamanho original).
- Tamanho da entrada: 108,62 MB no total, media de 370,7 KB por imagem, maior imagem com 1.338,1 KB.
- Coleta: 8 chamadas a API e 351 candidatos. 51 foram descartados por MIME diferente de JPEG/PNG; nao houve falha HTTP nem assinatura de arquivo invalida.
- Manifesto com titulo, URL e SHA-256 de cada imagem: `cache/images/manifest.json`.

### Resultados (ms, 5 execucoes; p95 por nearest-rank, que com n=5 e o maximo)

| Ambiente | Configuracao | Execucoes (total) | Mediana | p95 | Saida |
| :--- | :--- | :--- | ---: | ---: | ---: |
| Chromium 151 headless | offscreen DEFLATE 6, entrada Blob | 5335,0 / 5179,1 / 5166,0 / 5662,4 / 5637,3 | **5335,0** | **5662,4** | 108,24 MB |
| Chromium 151 headless | dock STORE, entrada Blob | 774,2 / 770,9 / 785,4 / 785,3 / 763,8 | 774,2 | 785,4 | 108,68 MB |
| Node 24.18 | offscreen DEFLATE 6, Uint8Array | 6363,3 / 6625,6 / 6618,2 / 6569,2 / 5304,0 | 6569,2 | 6625,6 | 108,24 MB |
| Node 24.18 | offscreen DEFLATE 6, base64 | 8583,5 / 8765,9 / 8172,3 / 8154,8 / 8504,6 | 8504,6 | 8765,9 | 108,24 MB |
| Node 24.18 | dock STORE, Uint8Array | 356,6 / 346,4 / 324,8 / 330,6 / 329,7 | 330,6 | 356,6 | 108,68 MB |

Conversao do ZIP para data URL: 431,4 ms de mediana no Chromium (FileReader); 51,6 ms em Node (`Buffer.toString('base64')`, que nao e o mesmo mecanismo).

### Leitura
- A configuracao que a SPEC atribui ao offscreen (DEFLATE 6) nao atende < 4,5 s neste corpus. Pior ainda, a compressao e inutil aqui: JPEG ja vem comprimido e a saida (108,24 MB) ficou so 0,35% menor que a entrada (108,62 MB).
- A configuracao STORE ficaria dentro da meta (774 ms no Chromium).
- Nenhum remetente de `OFFSCREEN_ZIP_REQUEST` (`extension/background.js:475`) foi encontrado em `src/` ou `extension/` (busca textual, incluindo `extension/assets/dock.js`). Hoje o caminho de ZIP da UI e o do dock, que usa STORE e busca cada item por `/api/proxy-media`.

### Limitacoes
- Node e Chromium headless sao proxies do documento offscreen; nao foi medido dentro do offscreen document real da extensao.
- n = 5 execucoes; o p95 e o maximo das 5.
- O corpus e um recorte aleatorio da Commons com thumbnails de ate 1024 px. Paginas reais podem ter outra distribuicao de tamanhos e formatos (WebP, GIF).
- Nao houve controle de carga de outros processos na maquina durante a medicao.

---

## CA-02: HLS para MP4

### Veredito: nao implementado

Leitura do codigo (`src/` e `extension/`; busca por hls.js, m3u8, MediaRecorder, MediaSource/SourceBuffer, mux.js, ffmpeg, remux/transmux):

| Local | O que faz com HLS |
| :--- | :--- |
| `extension/background.js:181-219` | `webRequest.onCompleted` detecta URLs `.m3u8` e envia `video_stream_detected` para a aba. Descarta explicitamente `.ts`, `.m4s`, `.m4a`, `.aac` e `frag=`/`chunk=`/`range=`/`bytes=` (linhas 191-202): **nenhum segmento e capturado**. |
| `extension/content.js:912-931` | Procura URLs `.m3u8` em `<script>` e cria um item `hls_stream` so com a URL. |
| `extension/content.js:3488-3538` | Recebe a deteccao e adiciona ou associa um item de video com `src` = URL da playlist; descarta segmentos de novo (3491-3502). |
| `src/components/LightboxModal.tsx:202-236` | `hls.js` (1.7.2): `loadSource` + `attachMedia` no `<video>`, **so reproducao**. |
| `src/components/NexusExtractorDock.tsx:88-117` | O mesmo: reproducao com hls.js. |
| `src/components/NexusExtractorDock.tsx:839-860` | ZIP: um item `video` recebe extensao `.mp4` (842) e os bytes de `item.src` via `/api/proxy-media` (852). Com `.m3u8`, **grava o texto da playlist com nome .mp4**. |
| `server.ts:134-152` | `/api/proxy-media` repassa os bytes sem transformar. |
| `src/components/LightboxModal.tsx:110-121` | "Extrair audio" reembala o arquivo inteiro como `audio/mp4` e baixa como `.m4a`, sem demux. |
| `extension/content.js:2157-2168`, `src/components/InlineMediaAccordion.tsx:155-163` | Download direto por `<a download=".mp4">` da URL; em HLS isso baixa a playlist. |

Nao foram encontrados `MediaRecorder`, `MediaSource`/`SourceBuffer` proprios, mux.js, ffmpeg.wasm nem concatenacao de segmentos (o unico `MediaSource` citado e um comentario em `content.js:592`). O texto de `src/components/BrainstormSection.tsx:25` ("remonta os segmentos e entrega o vídeo original em MP4") descreve algo que nao existe no codigo.

### Sonda executada (`scripts/bench/hls-probe.ts`)
Stream publico `https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8`: HTTP 200, `content-type: audio/mpegurl`, 752 bytes, comeca com `#EXTM3U`, sem caixa `ftyp` (nao e MP4). Tem 5 variantes; a primeira tem 64 segmentos `.ts` e 634,6 s. E exatamente esse texto que o ZIP do dock gravaria como `.mp4`.

### O que seria necessario
1. Baixar e fazer parse da master playlist, escolher a variante e baixar a media playlist e os segmentos (`.ts` ou fMP4 `.m4s`), incluindo `EXT-X-MAP`, `EXT-X-KEY` (AES-128) e trilhas de audio alternativas (`EXT-X-MEDIA`).
2. Fazer transmux de MPEG-TS para fMP4/MP4 sem reencode (mux.js ou o transmuxer do hls.js em worker), ou usar ffmpeg.wasm (`-c copy`). Com trilha de audio separada, fazer mux de A/V alinhando por PTS/DTS.
3. Montar em memoria (offscreen), com limite de tamanho, e baixar.
4. Medir: sincronia A/V (diferenca de PTS inicial entre as trilhas; a meta e 0 ms), duracao final contra a soma de `EXTINF` e reproducao correta (ffprobe).

---

## CA-03: Otimizacao de SVG

### Metodo
- Script: `scripts/bench/svg-optimize.ts` (`npm run bench:svg`). Importa `sanitizeAndOptimizeSvg` de `src/utils/forensicsAndProcessing.ts` sem modifica-la. A variavel `SVG_OPTIMIZER_MODULE` aponta para outra versao do modulo e `BENCH_TAG` separa os arquivos de saida. O SHA-256 do fonte medido fica gravado no campo `optimizer`.
- Duas versoes medidas, com o mesmo corpus e o mesmo validador:
  - **baseline `5ee5811`**: `git show 5ee5811:src/utils/forensicsAndProcessing.ts`, fonte com SHA-256 `41197a9a...`, a versao regex (linhas 43-98) presente no inicio da auditoria. Execucao de 2026-09-14T12:55:36Z. Os mesmos numeros ja tinham saido na execucao das 12:45:09Z contra a arvore de trabalho, antes da alteracao.
  - **arvore de trabalho `8f4efc11`**: fonte com SHA-256 `8f4efc112373...`, alterado por outro agente, nao commitado, e que declara SVGO em `src/utils/svgOptimizer.ts` como otimizador principal. Execucao de 2026-09-14T12:55:41Z. O hash foi conferido de novo apos a execucao e nao mudou. Como o arquivo esta em edicao, estes numeros valem so para esse hash.
- Validacao da entrada e da saida em duas camadas:
  1. Verificador proprio `scripts/bench/lib/xml-check.ts`: boa formacao, entidades do DOCTYPE, atributos duplicados e prefixos de namespace. Cobertura parcial.
  2. Chromium 151 `DOMParser.parseFromString(s, 'image/svg+xml')`: sem `<parsererror>`, root `svg` no namespace `http://www.w3.org/2000/svg`. **Esta foi a base do veredito.**
- Concordancia entre as duas camadas: 446/446 documentos (223 entradas + 223 saidas), sem divergencia.
- Tambem checado: preservacao de `viewBox`/`width`/`height` no root, validade do viewBox da saida (4 numeros, largura e altura > 0), `reductionPercentage` declarado (usa `String.length` e arredonda) e reducao real em bytes UTF-8.

### Populacao
- n = 223 SVGs, 22,01 MB no total:
  - 220 da Wikimedia Commons: busca `filemime:image/svg+xml`, `gsrsort=random`, arquivo original <= 3 MB. Foram 5 chamadas a API e 221 candidatos; 1 descartado por nao conter `<svg`; nenhum descartado por tamanho.
  - 3 do repositorio: `extension/icons/icon16.svg`, `icon48.svg`, `icon128.svg`. `public/` nao tem .svg.
- Todas as 223 entradas sao validas no Chromium.

### Resultados

| Metrica (n=223, mesmo corpus) | baseline `5ee5811` | arvore `8f4efc11` |
| :--- | ---: | ---: |
| reductionPercentage declarado: media / mediana | 8,27% / **4%** | 17,81% / **12%** |
| p10 / p90 (nearest-rank) | 0% / 22% | 4% / 39% |
| min / max | 0% / 56% | 0% / 85% |
| Arquivos com reducao declarada >= 25% | 16 (7,17%) | 72 (32,29%) |
| Reducao real em bytes: media / mediana | 8,23% / 4,26% | 17,84% / 11,68% |
| Arquivos com reducao em bytes >= 25% | 16 (7,17%) | 71 (31,84%) |
| Reducao agregada em bytes (entrada 22,01 MB) | 3,36% (-> 21,27 MB) | 15,17% (-> 18,67 MB) |
| Arquivos que **cresceram** | 3 (ate +0,71%) | 0 |
| **Entrada valida -> saida invalida** | **35 (15,7%)** | **0** |
| Saidas validas (Chromium) | 188 | 223 |
| Saidas com viewBox valido | 180 | 222 |
| viewBox inserido / com dimensao errada | 45 / 7 | 67 / 0 |
| Perda de viewBox/width/height existentes no root | 0 | 0 |
| Atendem o CA-03 por arquivo (valido + viewBox valido + >= 25%) | 10 (4,48%) | 72 (32,29%) |
| Tempo da funcao (mediana por arquivo) | 0,14 ms | 0,88 ms |
| Concordancia verificador proprio x Chromium | 446/446 | 446/446 |

Icones do repositorio (3): 2% de reducao no baseline e 4% na arvore, validos nas duas versoes. No baseline, 5 dos 16 arquivos com reducao >= 25% sairam quebrados. Na arvore, 1 arquivo valido saiu sem viewBox, e 1 arquivo muda de lado do limiar de 25% conforme a reducao seja contada em UTF-16 ou em bytes.

### Defeitos do otimizador

Encontrados na versao baseline `5ee5811`. Este benchmark nao alterou `src/`. A coluna "arvore `8f4efc11`" diz apenas o que foi medido nessa versao, sem revisao do codigo novo.

| Defeito | baseline `5ee5811` | arvore `8f4efc11` |
| :--- | :--- | :--- |
| D1 prefixo sem namespace | 35 arquivos | 0 arquivos invalidos |
| D2 viewBox com dimensao errada | 7 arquivos | 0 |
| D3 colapso com xml:space="preserve" | 32 arquivos sinalizados | 32 sinalizados; o sinal e so a presenca do atributo, colapso nao verificado nesta versao |
| D4 DOCTYPE interno / namedview com filhos | reproduzido em SVG sintetico | nao testado com o SVG sintetico |

Na arvore `8f4efc11`, o `reductionPercentage` passou a ser calculado em bytes UTF-8, conforme o diff do fonte. Os arquivos de detalhe da versao baseline sao `svg-optimize-files-baseline-5ee5811.json`.

**D1: remove a declaracao de namespace e deixa o prefixo em uso (35 arquivos).** As linhas 56-60 apagam `xmlns:sodipodi="..."` e `xmlns:inkscape="..."`, mas so removem `inkscape:version` e `<sodipodi:namedview .../>` autofechado. Atributos como `sodipodi:docname`, `sodipodi:version` e `inkscape:connector-curvature` continuam no arquivo, e o Chromium rejeita o documento. Distribuicao: 32 casos com `sodipodi` e 3 com `inkscape`. Exemplos reais (arquivos publicos da Commons):
- `003_Localitzaci_d_Esparreguera_respecte_del_Baix_Llobregat.svg`: Chromium "Namespace prefix sodipodi for version on svg is not defined"; o atributo e `sodipodi:version="0.32"` no `<svg>`.
- `005_PiratePartiesMap11.svg`: mesmo erro, `sodipodi:version` no root.
- `014_Ongoing_Conflicts_around_the_World.svg`: `sodipodi:docname` no root.
- `016_Louisiana_87_2008_.svg`: `inkscape:connector-curvature` em `<path>`.

Lista completa em `svg-optimize-files-baseline-5ee5811.json` (`brokenByOptimizer: true`).

**D2: viewBox inserido com dimensao de outro elemento (7 arquivos).** As linhas 69-74 pegam o primeiro `width="N"`/`height="N"` inteiro do documento inteiro, nao do root. Se o root usa `width="475.00"` (decimal), o regex `(\d+)` nao casa e o valor vem de um filho. Exemplo: `007_Population_-_Municipality_code_48082.svg`, com root `width="475.00" height="355"`, recebeu `viewBox="0 0 467 355"`. O mesmo acontece em `008_...55265.svg`, `056_...09019.svg` e `057_...10126.svg`. O XML continua valido, mas a escala muda.

**D3: colapso de espacos em conteudo com `xml:space="preserve"` (32 arquivos, risco semantico).** A linha 65 troca `\s+` por um espaco no documento inteiro, inclusive em `<text>` preservado e em `<style>`/CDATA. Isso nao quebra o XML; o efeito visual nao foi medido.

**D4: DOCTYPE com subconjunto interno e `sodipodi:namedview` com filhos.** Nao apareceram como causa neste corpus, mas foram reproduzidos com um SVG **sintetico** (nao vem da Commons). Com `<!DOCTYPE svg [<!ENTITY ns_svg "...">]>`, o regex `/<!DOCTYPE.*?>/` corta no primeiro `>` e deixa `]>` antes do root. Um `<sodipodi:namedview>` com filho `<inkscape:page/>` perde a abertura e deixa `</sodipodi:namedview>` orfao. Saida sintetica obtida:
`]> <svg viewBox="0 0 10 10" xmlns="&ns_svg;" width="10" height="10"></sodipodi:namedview><g inkscape:label="L"/></svg>`, que tem texto fora do root, fechamento sem abertura, entidade nao declarada e prefixo sem namespace.

**Metrica (baseline):** `reductionPercentage` conta unidades UTF-16, nao bytes. Neste corpus nenhum arquivo mudou de lado do limiar de 25% por causa disso na versao baseline.

**Veredito CA-03.** Nas duas versoes a mediana de reducao ficou abaixo de 25% (4% no baseline, 12% na arvore `8f4efc11`), e so 4,48% e 32,29% dos arquivos, respectivamente, atendem o criterio completo. A SPEC nao diz se o criterio vale por arquivo ou pelo agregado; o resultado e **falha** em qualquer das duas leituras. A validade XML deixou de falhar na arvore `8f4efc11`.

### Limitacoes
- Integridade visual (rasterizar antes e depois e comparar pixels) **nao foi medida**.
- O corpus da Commons tem muitos SVGs gerados por Inkscape e por scripts de mapas. SVGs extraidos de sites (icones inline, sprites) podem ter outra distribuicao; os 3 icones do repositorio sao pouco representativos.
- O otimizador nao e SVGO. A SPEC cita SVGO, mas o codigo e um conjunto de regex (`forensicsAndProcessing.ts:48-66`).

---

## Como reproduzir

```bash
npm run bench:zip                        # CA-01 (baixa 300 imagens na 1a vez; ~15-20 min de download)
npm run bench:svg                        # CA-03 (baixa 220 SVGs na 1a vez; ~6 min)
# CA-03 em outra versao do otimizador, com saida separada:
git show 5ee5811:src/utils/forensicsAndProcessing.ts > /tmp/opt/src/utils/forensicsAndProcessing.ts
git show 5ee5811:src/types.ts > /tmp/opt/src/types.ts
SVG_OPTIMIZER_MODULE=/tmp/opt/src/utils/forensicsAndProcessing.ts BENCH_TAG=baseline-5ee5811 npx tsx scripts/bench/svg-optimize.ts
npx tsx scripts/bench/hls-probe.ts       # CA-02 (sonda)
# opcoes: --no-browser (so Node) | --download-only (so monta o corpus)
```

O Chromium e procurado em `playwright` local, em `PLAYWRIGHT_MODULE` ou em `%APPDATA%/npm/node_modules/@playwright/mcp`. Se o binario esperado nao existir, o script usa o `chromium_headless_shell-*` ou `chromium-*` mais recente em `%LOCALAPPDATA%/ms-playwright`. Rodando de novo, as imagens sorteadas podem ser outras; para repetir exatamente, mantenha `cache/`.
