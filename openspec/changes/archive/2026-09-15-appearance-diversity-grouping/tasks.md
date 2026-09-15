## 1. Regra de site

- [x] 1.1 `src/services/dossier/siteGrouping.ts`: `siteKeyOf` (com plataformas de hospedagem por subdomínio), `isWikimediaFamily`, `diversifyBySite`, `groupAppearancesBySite`
- [x] 1.2 `tests/site-grouping.test.ts` (subdomínios, sufixos compostos, família Wikimedia, blogs do Blogspot, diversificação, grupos): 29/29

## 2. Limites diversificados

- [x] 2.1 Motor: páginas enriquecidas escolhidas com `diversifyBySite` (real: 11 sites externos entre as páginas enriquecidas, `estranky.cz` 1 vez em vez de 2)
- [x] 2.2 Importação: limite alterna entre buscadores e, dentro de cada um, entre sites (`imported-links` 9/9)
- [x] 2.3 Sintetizador: `stats.distinctSites` e total de sites no relatório Markdown (`dossier-endpoints` 49/49)

## 3. Interface

- [x] 3.1 `DossierV2View`: contador "N aparições em M sites", agrupamento por site (padrão) recolhível, alternância para lista (real: "64 aparições em 13 sites", grupo wikipedia.org com 52)
- [x] 3.2 Filtro "Somente outras fontes" com contagem de ocultas (real: 11 sites visíveis, 53 ocultadas)

## 4. Verificação

- [x] 4.1 `tsc` 0 erros, `npm test` sem falhas, `build:extension` OK, `test:e2e-import` 8/8, `test:e2e-ui` 7/7
- [x] 4.2 Teste real na Apollo 8 (`audit/evidence/e2e/real-assisted-search/`): grupos por site, filtro de outras fontes e 13 sites distintos; revelou dois blogs do Blogspot no mesmo grupo, corrigido com a regra de plataformas de hospedagem
