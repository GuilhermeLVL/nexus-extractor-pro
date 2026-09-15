## Why

A auditoria de UX de 2026-09-15 (`audit/reports/20-auditoria-ux-2026-09-15.md`) é a fase 1 de 5 do redesenho pedido pelo usuário. Ela encontrou recursos que não funcionam ou fingem funcionar, falhas silenciosas no caminho principal e poluição nas páginas visitadas.

Decisões do usuário (2026-09-15):
- **Recursos falsos:** remover da interface.
- **Botões sobre as imagens dos sites e "Citar":** aparecer só ao passar o mouse, sem mexer no layout do site.
- **Linha geral:** "Essencial na frente".

## What Changes

**Remover o que não funciona**
- Configurações do dock sem efeito: Deep Mining, velocidade de rolagem, limite de mídias e webhook com "Testar" falso.
- Botões "Biometria Facial & Identidade OSINT" do dock (idênticos à busca reversa).
- A promessa de "biometria facial" no Lightbox.
- "Extrair Áudio" nos dois pontos do Lightbox (hoje só reempacota o vídeo como `.m4a`).
- "Transcrever (não implementado)" no controlador de vídeo.
- Diagnóstico fixo de Tratativas ("~60% a 75% menor", alfa deduzido pela URL, "adequado para telas de alta densidade").
- "Padrão NBR 6023:2018 Validado" e o Q-ID fixo "Q2054" em Citações.

**Feedback verdadeiro no caminho principal**
- ZIP em lote com progresso ("Baixando 12 de 80") e resumo final ("78 baixadas, 2 falharam").
- Sem arquivos `.txt` fingindo ser mídia.
- Erro visível quando o ZIP falha.
- Toast no lugar dos `alert()` nativos do dock.
- "Baixar como PNG/JPG" que falha avisa e pede confirmação antes de baixar o original.
- Popup numa aba aberta antes da instalação: injeta a extensão sob demanda (`chrome.scripting`), ou, se não puder, mostra "Recarregue esta página para usar o Nexus" sem fechar.

**Página visitada limpa**
- **Botão Nexus sobre mídias:**
  - aparece só com o mouse sobre a mídia, num único botão flutuante reposicionado;
  - não injeta um botão por imagem;
  - não altera `position` dos elementos do site.
- **"Citar":** aparece só com o mouse sobre o texto selecionado.

## Impact

- `src/components/NexusExtractorDock.tsx`, `LightboxModal.tsx`, `UniversalVideoController.tsx`, `AssetTreatmentsModal.tsx`, `KnowledgeQuotesModal.tsx`, `UnifiedInspectorSheet.tsx`.
- `extension/content.js`, `extension/popup.js`, `extension/background.js`.
- Testes: `tests/ux-honesty.test.ts` (varredura de textos e recursos removidos) e fixtures E2E (download com falha, botão no hover sem mudar layout, popup em aba antiga).
