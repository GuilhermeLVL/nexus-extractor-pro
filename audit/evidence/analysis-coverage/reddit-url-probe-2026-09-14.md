# Teste direto das URLs de imagem do Reddit (Tier 0)

- **Data:** 2026-09-14
- **Ferramenta:** `curl.exe` com User-Agent Chrome 140 e `Accept: image/*`.
- **Variantes:** sem Referer, com `Referer: https://www.reddit.com/` e com `Origin: chrome-extension://...`.
- **Origem das URLs:** `audit/evidence/analysis-coverage/dockgrid/probe-thumbs.json` e `deep/reddit-brasil-deep.json`.

| URL | sem Referer | Referer reddit | Origin extensão |
|---|---|---|---|
| `i.redd.it/i-found-courages-house-in-rural-nebraska-v0-gqmq9s9awhph1.jpeg` | 403 text/html | 403 | 403 |
| `i.redd.it/gqmq9s9awhph1.jpeg` | 200 image/jpeg | 200 | 200 |
| `i.redd.it/fall-in-mt-baker-wilderness-wa-usa-1370x2048-v0-avnc8jpbayoh1.jpeg` | 403 text/html | 403 | 403 |
| `i.redd.it/avnc8jpbayoh1.jpeg` | 200 image/jpeg | 200 | 200 |
| `i.redd.it/exatamente-isso-v0-bg1h9nd7i4mh1.jpeg` | 403 text/html | 403 | 403 |
| `i.redd.it/bg1h9nd7i4mh1.jpeg` | 200 image/jpeg | 200 | 200 |
| `i.redd.it/minha-esposa-acabou-de-receber-isso-no-local-de-trabalho-v0-mfbdmd2yhiph1.png` | 403 text/html | 403 | 403 |
| `i.redd.it/mfbdmd2yhiph1.png` | 200 image/png | 200 | 200 |
| `preview.redd.it/exatamente-isso-v0-bg1h9nd7i4mh1.jpeg` (sem query `s=`) | 403 text/html | 403 | 403 |

## Conclusão

`extension/content.js:403-405` troca `preview.redd.it` por `i.redd.it` mantendo o nome com slug (`<titulo>-v0-<id>.<ext>`) e remove a query. Esse nome não existe em `i.redd.it`, então a resposta é 403 em 4 de 4 casos. Referer e Origin não mudam o resultado, portanto não se trata de bloqueio por origem. O formato `i.redd.it/<id>.<ext>` responde 200 em 4 de 4 casos.

A correção proposta (change `capture-coverage`) tem três partes:
1. extrair o `<id>` após `-v0-`;
2. validar o candidato (200 + `image/*`);
3. em caso de falha, manter a URL assinada original com a query.

Limite da amostra: 4 imagens de 3 subreddits.
