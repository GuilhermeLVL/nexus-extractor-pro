## 1. Base

- [x] 1.1 `docs/GLOSSARIO-UX.md` (regras, glossário, ícones)
- [x] 1.2 `tests/ux-language.test.ts` (jargão, palavras sem acento, `uppercase` em títulos)

## 2. Textos e ícones por área

- [x] 2.1 Painel: `NexusExtractorDock.tsx`, `ExtensionDockApp.tsx`, `CommandPaletteModal.tsx`
- [x] 2.2 Investigar: `DossierSidePanel.tsx`, `DossierV2View.tsx`, `dossierLabels.ts`, `NexusUnifiedDossierModal.tsx`
- [x] 2.3 Detalhes e tela cheia: `UnifiedInspectorSheet.tsx`, `LightboxModal.tsx`, `UniversalVideoController.tsx`, `DevToolsPanel.tsx`
- [x] 2.4 Ferramentas: `ArtStudioModal.tsx`, `ArtConverterModal.tsx`, `AssetTreatmentsModal.tsx`, `KnowledgeQuotesModal.tsx`
- [x] 2.5 Extensão: `popup.html`, `popup.js`, textos da interface injetada em `content.js`, menu de contexto em `background.js`

## 3. Verificação

- [x] 3.1 Testes E2E atualizados para os novos rótulos
- [x] 3.2 `tsc`, `npm test`, `build:extension`, E2E completos, axe sem `button-name`, capturas depois
