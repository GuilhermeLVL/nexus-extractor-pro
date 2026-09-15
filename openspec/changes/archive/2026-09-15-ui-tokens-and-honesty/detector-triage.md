# Triagem do detector de UI (impeccable 3.9.1)

Alvos (os mesmos da linha de base): `src/components`, `src/extension`, `extension/popup.html`, `extension/content.js`, `extension/styles.css`.

| Rodada | Achados |
|---|---|
| Linha de base (relatório 17) | 32 |
| Após relatório 18 | 22 |
| Início desta change | 23 |
| Fim desta change | 22, com **0 reais** |

## Achado real, corrigido

| Padrão | Local | Correção |
|---|---|---|
| `flat-type-hierarchy` | `extension/popup.html` (6 tamanhos de 9 a 12 px, razão 1,3) | Escala de 3 passos: 10 / 13 / 20 px (razão 2,0). Título em uma linha, sem transbordar a 380 px (`audit/evidence/e2e/popup-type-scale.png`). |

## Falsos positivos (22)

| Padrão | Qtd. | Local | Por que não é problema |
|---|---|---|---|
| `broken-image` | 6 | `ArtConverterModal.tsx:36`, `UnifiedInspectorSheet.tsx:226`, `NexusExtractorDock.tsx:1637`, `content.js:599/933/3700` | O `<img>` está em comentário de código, não em marcação. |
| `gray-on-color` | 3 | `AssetTreatmentsModal.tsx:417`, `DevToolsPanel.tsx:309`, `KnowledgeQuotesModal.tsx:409` | Texto `neutral-950`/`slate-950` (quase preto) sobre âmbar: contraste alto. |
| `gray-on-color` | 5 | `InlineMediaAccordion.tsx:352`, `LightboxModal.tsx:597/855/879`, `NexusUnifiedDossierModal.tsx:468` | A cor de fundo só existe em `hover:` com alfa (`/20`, `/50`) ou no outro ramo de uma classe condicional; o texto cinza nunca fica sobre o fundo colorido. |
| `border-accent-on-rounded` | 4 | `AssetTreatmentsModal.tsx:183/195/207/219` | Sublinhado de aba ativa (`border-b-2` com `rounded-t-lg`), padrão de aba. |
| `border-accent-on-rounded` + `side-tab` | 2 | `NexusExtractorDock.tsx:2967` | Ícone da alça de redimensionar (canto em L de 10 px), não um card. |
| `overused-font` | 2 | `src/extension/dock.html:10/20` | Plus Jakarta Sans é a fonte de texto definida em `DESIGN.md` (seção Tipografia). |
