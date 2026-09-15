## 1. Painel

- [x] 1.1 Cabeçalho único com um Fechar; abas Mídias e Investigar
- [x] 1.2 Card: seleção sempre visível, clique abre tela cheia, ações Baixar/Descobrir origem/Detalhes no foco e hover
- [x] 1.3 Rodapé fixo sem cobrir cards; "Baixar todas (N)" / "Baixar selecionadas (N)" e contador "X de Y"
- [x] 1.4 Perfis fora do painel (ações fixas); chip de rotina ativa com "Parar"
- [x] 1.5 Remover paginação morta e props não usadas

## 2. Descobrir origem

- [x] 2.1 Entradas (card, tela cheia, botão na página, menu de contexto) abrem Investigar com a imagem, sem captura de texto
- [x] 2.2 `WebSearchActions` único e `useImportedResults` no painel e no modal
- [x] 2.3 Remover dossiê v2 duplicado do modal e ações repetidas da tela cheia

## 3. Verificação

- [x] 3.1 E2E: baixar uma mídia pelo card, descobrir origem sem capturar texto, importação no modal, última linha visível
- [x] 3.2 axe sem violações no painel, na tela cheia e em Investigar; `tsc`, `npm test`, build, regressão E2E; capturas depois
