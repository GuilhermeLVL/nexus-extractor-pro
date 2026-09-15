## Why

Fase 3 de 5 do redesenho de UX (decisão do usuário, 2026-09-15: "Essencial na frente"). A auditoria (`audit/reports/20-auditoria-ux-2026-09-15.md`) mostrou quatro problemas de navegação.

**Painel Nexus (dock)**
- Dois níveis de barra e dois botões de fechar empilhados.
- Perfis (Básico, Criação, Código, Pesquisa) que mudam sozinhos quais botões aparecem, sem indicador.
- Clique no card seleciona em vez de abrir; não há "Baixar" no card.
- Ações só aparecem ao passar o mouse, sem acesso por teclado.
- A barra flutuante cobre a última linha de cards.

**Descobrir origem**
- Exige capturar o texto da página antes.
- Falha em páginas com pouco texto.
- Leva cerca de 10 cliques.
- O modal de dossiê não recebe os resultados importados dos buscadores.

**Duplicação**
- Mais de 10 entradas de busca reversa.
- 6 superfícies de dossiê.
- O mesmo dossiê v2 renderizado em duas abas do modal.
- Ações repetidas na barra e no menu da tela cheia.

**Código morto**
- Paginação que nunca aparece.
- Props de pausa, maximizar e feed global recebidas e nunca exibidas.

## What Changes

**Painel Nexus**
- **Cabeçalho:** uma barra só, com as abas Mídias e Investigar, busca, filtros, visualização, configurações e um único Fechar.
- **Cards:**
  - caixa de seleção sempre visível e acessível por teclado;
  - clique abre em tela cheia;
  - ações visíveis no foco e no hover: Baixar, Descobrir origem, Detalhes.
- **Rodapé:** fixo, sem cobrir conteúdo, com "Baixar todas (N)" ou "Baixar selecionadas (N)" e o contador "X de Y".
- **Perfis:** as ações fixas por card substituem os perfis do painel. A tela de detalhes mantém as seções Básico, Criação, Código e Pesquisa como abas explícitas.
- **Estado de rotinas:** "Rolar e coletar" e "Escolher na página" ligados mostram um chip no cabeçalho com "Parar".

**Descobrir origem**
- **Qualquer ponto de entrada:** card, tela cheia, botão sobre a mídia na página e menu de contexto abrem Investigar já com a imagem escolhida, sem exigir captura de texto.
- **Busca na web e importação unificadas:** um componente único (Buscar na web, com Lens, TinEye, Yandex, Bing e envio de arquivo) e um único ouvinte de "Importar resultados", usados pelo painel e pelo modal.
- **Duplicação removida:** o dossiê v2 duplicado sai do modal, e as ações repetidas saem da tela cheia (cada ação em um lugar).

**Limpeza**
- **Paginação morta e props não usadas:** removidas do dock.

## Impact

- `NexusExtractorDock.tsx`, `ExtensionDockApp.tsx`, `DossierSidePanel.tsx`, `NexusUnifiedDossierModal.tsx`, `LightboxModal.tsx`, `UnifiedInspectorSheet.tsx`, `extension/content.js` (entrada "Descobrir origem").
- Novo `src/components/dossier/WebSearchActions.tsx` e `src/hooks/useImportedResults.ts`.
- Testes E2E de fluxos (baixar uma mídia, descobrir origem sem capturar texto, importação no modal) e axe sem violações nas telas.
