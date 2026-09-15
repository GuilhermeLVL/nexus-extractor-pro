## Why

Fase 2 de 5 do redesenho de UX pedido pelo usuário (2026-09-15). A auditoria (`audit/reports/20-auditoria-ux-2026-09-15.md`) encontrou os seguintes problemas de texto e ícones:

- **Jargão na tela principal:** pHash, Sniper, Deep Miner, Auto-Miner, OSINT, DOM, MV3, CORS, Dorks, LoRA, I-XRAY.
- **Acentos faltando** ("Dossie de Investigacao", "Capturar Pagina", "Proveniencia").
- **Valores internos visíveis** ("key-points", "DRAFT", `google_vision:`, `GOOGLE_VISION_API_KEY`, "rode npm run dev").
- **CAIXA ALTA** nos títulos.
- **Nomes diferentes para a mesma ação:** baixar (5), dossiê (4), busca reversa (8).
- **Ícones repetidos com sentidos diferentes:** Target (4), Sparkles (5), Sliders (3).
- **Botões só com ícone sem `aria-label`:** o dock tem 34 rótulos para 83 botões.

## What Changes

- **`docs/GLOSSARIO-UX.md`:** regras de escrita, glossário com um nome por conceito e mapa com um ícone por conceito.
- **Textos reescritos segundo o glossário** em todos os componentes da extensão: painel, detalhes da mídia, tela cheia, modais de ferramentas, dossiê, popup e interface injetada. Isso inclui:
  - português com acentos;
  - caixa de frase;
  - verbos nos botões;
  - termos técnicos só em "Detalhes técnicos".
- **Limitações do dossiê:** o nome do campo técnico dá lugar a um rótulo legível ("Google Cloud Vision: não configurado"). Nomes de variáveis de ambiente e comandos de terminal ficam fora do texto principal.
- **Valores internos traduzidos:** nível de resumo, status do dossiê, qualidade da fonte, tipo de entidade e disponibilidade da IA.
- **Ícones:** trocados pelo mapa do glossário.
- **Botões só com ícone:** todos passam a ter `aria-label`.
- **Testes E2E:** atualizados para os novos rótulos.
- **`tests/ux-language.test.ts`:** varre os textos visíveis atrás de jargão proibido, palavras sem acento do glossário e `uppercase` em títulos.
- **Fora desta fase:** a landing (fase 5).

## Impact

- `src/components/*`, `src/extension/ExtensionDockApp.tsx`, `src/services/dossier/dossierLabels.ts`, `extension/popup.*`, `extension/content.js`, `extension/background.js` (menu de contexto).
- Testes E2E que localizam botões pelo nome.
