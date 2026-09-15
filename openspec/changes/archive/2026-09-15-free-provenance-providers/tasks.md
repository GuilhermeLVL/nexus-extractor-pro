## 1. Wikimedia Commons

- [x] 1.1 `wikimediaCommonsService.ts`: SHA-1 → `allimages`; `globalusage` (ns 0, limite 50) e `imageinfo` (envio mais antigo); série, User-Agent descritivo, timeout (ao vivo: Earthrise → arquivo enviado em 2005-09-03 + 50 artigos, 10,7 s)
- [x] 1.2 Tipos: `DateConfidenceLevel` com `commons_upload`; campo `source` em `WebAppearance`; rótulos em `dossierLabels.ts` (tsc 0 erros)
- [x] 1.3 `tests/wikimedia-commons.test.ts` com fetch simulado (arquivo encontrado, sem correspondência, erro de rede): 17/17

## 2. SerpApi gratuito

- [x] 2.1 Account API antes do Lens; cota 0 → limitação sem chamar busca; buscas restantes no dossiê (`tests/dossier-endpoints.test.ts`)
- [x] 2.2 Cache em memória por URL da imagem (2ª consulta: 0 buscas e 0 consultas de cota)
- [x] 2.3 Testes com fetch simulado (cota esgotada, cache sem nova busca): `dossier-endpoints` 41/41

## 3. Busca manual assistida

- [x] 3.1 `/api/dossier/track` aceita `userProvidedUrls` (máx. 20, só http/https, `guardedFetch`); esquema `javascript:` ignorado no teste
- [x] 3.2 Dossiê devolve `manualSearchLinks` (Lens, TinEye, Yandex, Bing) para URL pública (teste + ao vivo)
- [x] 3.3 `DossierV2View`/painel lateral: botões de busca manual e campo de URLs informadas (`test:e2e-ui` checks 3b e 3c)

## 4. Verificação

- [x] 4.1 `.env.example` com `SERPAPI_KEY`, `GOOGLE_VISION_API_KEY` e `NEXUS_CONTACT`
- [x] 4.2 Teste ao vivo sem chave: Earthrise com arquivo do Commons e artigos listados (51 aparições, origem `commons_upload` 2005-09-03; a 1ª rodada revelou data de artigo virando origem, corrigido)
- [x] 4.3 `tsc` 0 erros, `npm test` sem falhas (commons 17/17, endpoints 41/41), `build:extension` OK, `test:e2e-ui` 7/7; Semgrep sem achado novo
