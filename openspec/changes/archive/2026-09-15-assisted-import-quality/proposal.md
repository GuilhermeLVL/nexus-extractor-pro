## Why

O teste real da busca assistida (2026-09-15, `audit/evidence/e2e/real-assisted-search/`) mostrou cinco defeitos que as páginas simuladas não pegavam.

1. **TinEye:** os resultados levam ~18 s para carregar (16.284 resultados para a Earthrise). O clique durante o carregamento respondeu "Nenhum link externo". Depois de carregar, a página tem 44 links externos reais (Shutterstock, Alamy, Wikipédia).
2. **Yandex:** o botão pegou a página inteira, com "outros tamanhos", imagens parecidas e o texto de descrição. As páginas que contêm a imagem ficam em `.CbirSitesList` / `.CbirSites-Item`. Os links vêm com `utm_medium`/`utm_source`, e alguns apontam direto para arquivos de imagem (`upload.wikimedia.org/...png`), que não são páginas.
3. **Origem errada:** a origem do dossiê virou "Data de publicação declarada pela página, 2013-05-23", de uma página russa achada no Yandex com um logo parecido. Página importada ou colada pelo usuário não confirma que contém a mesma imagem e não pode definir a data mais antiga comprovada.
4. **Lentidão:** com links importados, o rastreamento levou 67 s porque enriquece uma página por vez.
5. **Seletor de imagem:** o primeiro item do seletor era o logo da Wikipédia (`/static/images/icons/wikipedia.png`), e a foto do artigo ficava escondida entre ícones.

## What Changes

- **`searchResultLinks.js`:**
  - remove parâmetros de rastreamento (`utm_*`, `yclid`, `fbclid`, `gclid`);
  - descarta URLs de arquivos de imagem (extensão .jpg, .jpeg, .png, .gif, .webp, .avif, .svg, .bmp);
  - expõe o seletor preferido por buscador (Yandex: `.CbirSitesList`).
- **Botão de importar:**
  - coleta dentro do contêiner preferido quando ele existe;
  - sem links, tenta de novo por até 25 s mostrando "Aguardando os resultados carregarem...";
  - a coleta continua só depois do clique do usuário.
- **Motor e sintetizador:** aparições `mention` (importadas ou coladas) continuam listadas com a data da própria página, mas não entram na prova de data mais antiga nem viram "Aparição externa mais antiga" na linha do tempo.
- **Enriquecimento:** as páginas são enriquecidas com até 4 em paralelo.
- **Painel:** o seletor de imagem esconde ícones e logos (SVG, `/static/`, `icon`, `logo`, `sprite`, `favicon`) e já seleciona a primeira foto restante.

## Impact

- `extension/searchResultLinks.js`, `extension/content.js`, `src/services/dossier/reverseIntelligenceEngine.ts`, `src/services/dossier/dossierSynthesizer.ts`, `src/components/dossier/DossierSidePanel.tsx`.
- Testes: `tests/search-result-links.test.ts`, `tests/dossier-endpoints.test.ts`, `tests/e2e/result-import-fixture.mjs`, e o teste real repetido com a Earthrise.
