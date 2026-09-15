## 1. Commons a partir de miniaturas

- [x] 1.1 `commonsFileNameFromUploadUrl` e `lookupCommonsByUploadUrl` em `wikimediaCommonsService.ts` (prefixo MD5 do nome confere a URL)
- [x] 1.2 Motor usa o nome do arquivo quando a URL é miniatura (sem depender do SHA-1)
- [x] 1.3 Testes unitários (miniatura, original, URL que não é Wikimedia): commons 28/28; ao vivo com a miniatura de 330 px: 51 aparições, origem 2005-09-03, 10,7 s

## 2. Importação assistida

- [x] 2.1 `extension/searchResultLinks.js` (regras puras: buscador pela URL, filtro de domínios, limite 30) + teste Node 20/20
- [x] 2.2 `content.js`: botão "Nexus: importar resultados" só em páginas de resultado; coleta no clique; grava `nexus_imported_results` (E2E checks 2, 3, 4)
- [x] 2.3 Painel: botão "Buscar esta imagem nos buscadores" (4 abas) e escuta de importação com resumo (E2E checks 1 e 5)
- [x] 2.4 Servidor: `userProvidedUrls` com `{url, engine}` → fonte `found_via_<engine>` e rótulos

## 3. Verificação

- [x] 3.1 `tests/dossier-endpoints.test.ts` com objetos `{url, engine}`: 44/44
- [x] 3.2 `tests/e2e/result-import-fixture.mjs` 8/8 (abas criadas pelo service worker substituídas por registro: a 1ª rodada abriu os buscadores reais porque escapam do ctx.route)
- [x] 3.3 `tsc` 0 erros, `npm test` sem falhas, `build:extension` OK, `test:e2e-ui` 7/7, `openspec validate --strict`
