## 1. Utilitários

- [x] 1.1 `src/utils/imageConvert.ts`: `convertBlobToFormat`, `extensionForMime`, `isConvertibleModernFormat`, `detectAlpha`
- [x] 1.2 `src/utils/paletteExport.ts`: `hexToHsl`, `rgbToHsl`, `paletteToCssVariables`, `paletteToAse`

## 2. Funcionalidades

- [x] 2.1 ZIP: opção "Converter WebP/AVIF no ZIP" nas configurações, extensão pelo MIME real, `mimeType` no manifesto (evidência: `tests/e2e/creator-tools-fixture.mjs`)
- [x] 2.2 Inspector e ArtConverter usam `loadImageBlob` + `convertBlobToFormat`/`createImageBitmap`
- [x] 2.3 `NEXUS_GET_COMPUTED_STYLES` no `content.js` (evidência E2E: `borderRadius 16px`, `objectFit cover` reais) e consumo no Inspector com motivos
- [x] 2.4 DevToolsPanel com dimensões medidas, `type`/extensão reais e snippet fetch→data URI
- [x] 2.5 Conta-gotas com HSL real; exportar CSS variables e `.ase` (evidência: `tests/palette-export.test.ts`)
- [x] 2.6 Filtro "formato com transparência" e verificação de alfa no Inspector (E2E: `tests/e2e/ui-flows-fixture.mjs` check 2, "Tem pixels transparentes" num PNG RGBA real; corrigido também o Inspector abrindo na aba Usuário a partir do botão "Inspector Artista")
- [x] 2.7 Caminho offscreen sem uso removido (`background.js`, `offscreen.html/js`, permissão `offscreen`)
- [x] 2.8 Bug encontrado no teste: Alt+D (ZIP) chamava handler obsoleto com a lista vazia; corrigido com ref (evidência: download gerado pelo atalho no E2E)

## 3. Verificação

- [x] 3.1 `tests/palette-export.test.ts` (25 aprovados)
- [x] 3.2 `tests/e2e/creator-tools-fixture.mjs`: 5/5 (WebP→PNG com assinatura, sem RIFF, manifesto `image/png`, estilos computados reais)
- [x] 3.3 `tsc` (0), `npm test` (todas as suítes), `build:extension`
