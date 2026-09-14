# 14 — Continuacao: impressao digital real, identificacao de entidade e E2E ampliado

Data: 2026-09-14 · Branch: `audit/baseline` · Continua o relatorio 13 (nao o substitui).

## 1. Novos defeitos encontrados

| # | Defeito | Evidencia | Correcao |
|---|---|---|---|
| D17 | "SHA-256" falso no front | `forensicsAndProcessing.ts` `calculateSHA256`: sem SubtleCrypto devolvia hash de 32 bits preenchido com zeros ate 64 hex | Lanca erro; nunca devolve hash disfarcado |
| D18 | SHA-256 "de custodia" calculado sobre a URL | `UnifiedInspectorSheet.tsx:110` chamava `calculateSHA256(item.src)` (string da URL) | Hash dos bytes da midia (`loadImageBlob` + `sha256Hex`); erro exibido quando CORS/rede impedem |
| D19 | "pHash Deduplicacao" so comparava URLs | `NexusExtractorDock.tsx` `handleDeduplicatePHash` e mensagem "Todos os ativos sao visualmente distintos!" | pHash DCT dos pixels (ate 150 imagens, 4 em paralelo, Hamming <= 5), informando quantas nao puderam ser lidas |
| D20 | `computePHashFromCanvas` era aHash e devolvia `0000000000000000` em falha | `forensicsAndProcessing.ts` (funcao sem uso) | Removida; implementacao correta em `src/utils/imageFingerprint.ts` |
| D21 | Captura vazia virava titulo placeholder | `content.js`: ramo Reddit sempre gerava "Titulo do Topico: Pagina sem titulo"; conteudo caia para `document.title` | Sem texto real → `emptyReason` ("verificacao anti-robo ou exige login"), exibido no painel |
| D22 | Entidade = nome do site | Termos de busca mantinham "– Wikipédia, a enciclopédia livre"; E2E identificou a foto da Biblioteca Nacional como "Wikipédia" | `extractCleanSearchKeywords` remove sufixos de site, prefixo `330px-` e nomes de arquivo hash |
| D23 | Primeiro resultado da Wikipedia aceito sem relacao | E2E: icone do Reddit em r/EarthPorn → "Lista de não teístas" | Dossie automatico so aceita artigo cujo titulo corresponde aos termos (`titleMatchesKeywords`); consulta manual inalterada |
| D24 | Imagem sem alt herdava o titulo da pagina sem aviso | E2E: miniatura de outro video no YouTube atribuida a "Me at the zoo" | Scanner marca `titleFromPage`; dossie e Lens avisam "os termos vieram do titulo da PAGINA … pode nao ser o assunto principal" |

## 2. Implementado

- `src/utils/imageFingerprint.ts`: SHA-256 dos bytes, **pHash DCT 64 bits** (grade 32x32, coeficientes 8x8, mediana sem DC), aHash 8x8 e paleta, calculados no navegador; bytes obtidos direto ou pelo `/api/proxy-media` quando CORS bloqueia.
- Modal do dossie mostra SHA-256, pHash, aHash, dimensoes reais e paleta "calculada dos pixels"; esses itens saem de "Limitacoes" quando calculados; Markdown exportado inclui a impressao digital.
- E2E (`npm run test:e2e`) agora cobre, alem de dock/captura/resumo: dossie de imagem pelo caminho do menu de contexto, leitura do pHash, Lens sobre imagem, deteccao de marcadores de dado fabricado, aviso de titulo de pagina e download do ZIP na web app (valida arquivos exigidos pelo manifest).

## 3. Verificacao

`tsc --noEmit`: 0 erros. `npm test`: 5 suites, 47 + 18 + 52 + 71 + 15 = **203 passaram, 0 falharam**. Testes novos:
- `tests/image-fingerprint.test.ts` (15): SHA-256 contra vetor oficial; pHash estavel a brilho +25 (Hamming 4), reducao 50% (4) e ruido ±10 (0); imagem diferente Hamming 32.
- `tests/ai-honesty.test.ts` (+14, total 71): sufixos de site, nome de arquivo hash, filtro de relevancia da Wikipedia, aviso de titulo de pagina.

E2E final — Chromium 1234 headless, deslogado, UA de Chrome comum, servidor **sem GEMINI_API_KEY**, 1 execucao, 5 URLs publicas (`audit/evidence/e2e/results.json`):

| Site | Midias | Captura | Resumo sem chave | Dossie de imagem (menu de contexto) | Aviso titulo de pagina | pHash no navegador | Lens | Dado fabricado |
|---|---|---|---|---|---|---|---|---|
| Wikipedia (Biblioteca Nacional) | 30 | 105 paragrafos | erro explicito | "Biblioteca Nacional do Brasil" | sim | `94c8bcd34191cfe3` | concluiu | nao |
| Reddit r/EarthPorn | 16 | 1 paragrafo | erro explicito | termos da pagina (sem artigo) | sim | `ed9229cc922dd633` | concluiu | nao |
| YouTube ("Me at the zoo") | 25 | 5 paragrafos | erro explicito | "Me at the zoo" (miniatura de outro video) | sim | `a5d627762b7138a4` | concluiu | nao |
| X (@NASA) | 9 | 5 paragrafos | erro explicito | "NASA" | sim* | `efad2c0f8c693291` | concluiu | nao |
| Pinterest /ideas | 18 | 1 paragrafo | erro explicito | termos da pagina (sem artigo) | sim | `8f93b2c96862f19c` | concluiu | nao |

ZIP baixado pela web app: 19 arquivos, nenhum arquivo exigido pelo manifest ausente.

\* No X a imagem tem alt proprio, mas o item veio do caminho de fallback do menu de contexto (a URL usada nao coincidiu com a chave do cache do scanner), que marca titulo de pagina. Aviso conservador, nao dado falso.

Resultados variam entre execucoes (conteudo dos sites muda; Reddit serviu verificacao anti-robo quando o UA era "HeadlessChrome").

## 4. Ainda sem prova ou sem implementacao

1. IA com chave Gemini e IA local do navegador: nao exercitadas (sem chave; Built-in AI indisponivel no Chromium de teste).
2. Sites logados (Facebook, Instagram, OnlyFans, sites adultos): checklist do relatorio 13, secao 5.
3. Identificacao visual da entidade continua dependendo de titulo/alt/legenda ou da IA; sem IA, a imagem nao e "reconhecida", apenas contextualizada — e isso agora e dito na interface.
4. Upload automatico para TinEye/Baidu/Lenso/PimEyes/FaceCheck (queixa do historico) nao foi testado.
5. CA-01..06 do SPEC continuam nao medidos; `dock.js` 1,25 MB.
