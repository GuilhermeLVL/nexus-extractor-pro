## Why

O mapeamento de 2026-09-15 (`audit/traceability.md`) deixou parciais os requisitos de artista e desenvolvedor da SPEC:
- **RF-USR-03:** o ZIP grava WebP/AVIF com extensão `.jpg` e não converte.
- **RF-DEV-02:** CSS→Tailwind nunca recebe estilos reais.
- **RF-DEV-04:** o DevToolsPanel usa proporção `1.78` e dimensões `800×600` fixas quando o tamanho é desconhecido.
- **RF-ART-01:** o conta-gotas grava HSL igual ao hex, e não há exportação da paleta.
- **RF-ART-04:** o filtro "transparência" adivinha pelo formato.

Além disso, o caminho de ZIP via offscreen document está no código sem nenhuma chamada. A spec `product-scope-and-acceptance` o declara fora de escopo.

## What Changes

- **ZIP:**
  - opção de converter WebP/AVIF para PNG ou JPEG no lote, decodificando o blob já baixado (`createImageBitmap`), sem canvas contaminado por CORS;
  - nome do arquivo pelo MIME real;
  - manifesto do ZIP com `mimeType`.
- **Conversão individual:** Inspector e ArtConverter usam o mesmo conversor, sobre bytes obtidos por `loadImageBlob` (direto, depois proxy).
- **CSS→Tailwind:** o dock pede ao `content.js` os estilos computados do elemento (`NEXUS_GET_COMPUTED_STYLES`). Elemento ausente ou em iframe de outra origem mostra o motivo.
- **DevToolsPanel:**
  - dimensões medidas na imagem carregada;
  - sem proporção nem tamanho inventados;
  - `type` e extensão pelo formato real;
  - snippet fetch→data URI.
- **Paleta:** HSL real no conta-gotas; exportação em variáveis CSS e arquivo `.ase`.
- **Transparência:** o filtro passa a se chamar "formato com transparência"; o Inspector mostra se a imagem tem canal alfa, verificado nos pixels.
- **Remoção:** sai o caminho offscreen sem uso (`background.js`, `offscreen.html/js`, permissão `offscreen`).

## Capabilities

### New Capabilities

- `creator-dev-tooling`: conversão, estilos computados, snippets e paleta com dados reais.

### Modified Capabilities

- Nenhuma.

## Impact

`src/utils/imageConvert.ts` (novo), `src/utils/paletteExport.ts` (novo), `NexusExtractorDock.tsx`, `UnifiedInspectorSheet.tsx`, `ArtConverterModal.tsx`, `DevToolsPanel.tsx`, `src/types.ts`, `extension/content.js`, `extension/background.js`, `extension/manifest.json`, `extension/offscreen.*`, `tests/palette-export.test.ts`, `tests/e2e/creator-tools-fixture.mjs`.
