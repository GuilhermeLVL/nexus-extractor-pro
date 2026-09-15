## Why

No teste manual de 2026-09-15 o usuário observou que as aparições "trazem muito do mesmo site", sem diversificação nem agrupamento, e que é comum a mesma imagem estar várias vezes no mesmo site. Evidência do teste real (`audit/evidence/e2e/real-assisted-search/`):
- **Concentração num site:** dos 64 resultados do emblema da Apollo 8, 51 eram da família Wikipédia/Commons (um artigo por idioma).
- **Repetição no TinEye:** o mesmo site aparecia mais de uma vez (`mesic.estranky.cz` duas vezes).
- **Limite de enriquecimento mal aproveitado:** as 15 páginas enriquecidas com data e Internet Archive seguem a ordem de chegada, então vagas vão para várias páginas do mesmo site e fontes diferentes ficam de fora.

## What Changes

- **`siteGrouping.ts` (regra pura):**
  - chave de site pelo domínio registrável: remove `www.`/`m.`, trata sufixos compostos como `com.br`, `org.br`, `gov.br`, `co.uk`, `com.au`;
  - família Wikimedia (`wikipedia.org`, `wikimedia.org`, `wikidata.org`, `wikiquote.org` etc.) com rótulo próprio e contagem de idiomas;
  - `diversifyBySite` (um item de cada site por vez);
  - `groupAppearancesBySite` (grupos ordenados preservando a ordenação escolhida).
- **Motor:** as páginas enriquecidas passam a ser escolhidas alternando entre sites.
- **Importação:** o limite de 20 links alterna entre buscadores e, dentro de cada buscador, entre sites.
- **Dossiê v2 (interface):**
  - visão "Agrupar por site", ativa por padrão, com grupos recolhíveis ("wikipedia.org — 50 páginas em 32 idiomas");
  - filtro "Somente outras fontes", que esconde a família Wikimedia e o site da página capturada;
  - contador "N aparições em M sites".
- **Relatório Markdown:** passa a listar o total de sites distintos.

## Impact

- Novo `src/services/dossier/siteGrouping.ts`.
- `reverseIntelligenceEngine.ts`, `importedLinks.ts`, `dossierSynthesizer.ts` (`stats.distinctSites`), `src/types/dossier.ts`, `DossierV2View.tsx`.
- Testes: `tests/site-grouping.test.ts`, `tests/imported-links.test.ts`, `tests/dossier-endpoints.test.ts`, fixture E2E e teste real repetido.
