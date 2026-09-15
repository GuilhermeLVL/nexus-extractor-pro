## 1. Importação

- [x] 1.1 `searchResultLinks.js`: remover `utm_*`/`yclid`/`fbclid`/`gclid`, descartar arquivos de imagem, `containerSelectorFor(engine)` + testes (27/27, com URLs reais do Yandex)
- [x] 1.2 `content.js`: coleta no contêiner preferido; espera de até 25 s com aviso (real: TinEye 30 links, Yandex 3 da seção Sites)

## 2. Dossiê

- [x] 2.1 `mention` fora da prova de origem (motor) e fora de "Aparição externa mais antiga" (sintetizador) + teste (endpoints 47/47; real: origem continua `commons_upload` com 13 páginas importadas)
- [x] 2.2 Enriquecimento com até 4 em paralelo (real: 67 s → 18,7 s)

## 3. Painel

- [x] 3.1 Seletor com ícones/logos no fim, marcados, e a primeira foto pré-selecionada (real: emblema da Apollo 8 pré-selecionado)

- [x] 3.2 Miniaturas de `thumb.wikimedia.org` reconhecidas + teste com a URL real (commons 29/29; real: 51 aparições, envio 2006-08-13)
- [x] 3.3 Limite de 20 links dividido entre buscadores, com aviso do que ficou de fora (`tests/imported-links.test.ts` 8/8; real: os 3 do Yandex entraram)

## 4. Verificação

- [x] 4.1 `tsc` 0 erros, `npm test` sem falhas, `build:extension` OK, `test:e2e-import` 8/8, `test:e2e-ui` 7/7
- [x] 4.2 Teste real repetido 3 vezes em pt.wikipedia.org/wiki/Apollo_8 (`audit/evidence/e2e/real-assisted-search/`): Commons 51, TinEye 30, Yandex 3, origem `commons_upload`, 18,7 s; Google Lens com captcha no navegador automatizado e Bing sem resultados (limites declarados)
