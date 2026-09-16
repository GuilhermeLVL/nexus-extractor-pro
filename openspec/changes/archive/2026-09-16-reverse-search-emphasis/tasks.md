## 1. Mais buscadores e botão único

- [x] 1.1 `buildReverseSearchLinks` (liveOsintHarvester.ts): adicionar `sauceNao` e `iqdb`
- [x] 1.2 `background.js` `OPEN_ASSISTED_SEARCH`: adicionar os alvos `saucenao` e `iqdb`
- [x] 1.3 `WebSearchActions.tsx`: botão único "Buscar em todos" (com contagem), substituindo os dois botões separados; grid unificado com os 8 buscadores (6 por link + Baidu/Lenso por envio)
- [x] 1.4 `onUploadSearch` ganha parâmetro opcional de lista de engines; `NexusUnifiedDossierModal.tsx` atualizado

## 2. Verificação

- [x] 2.1 `tsc`, `npm test`, build
- [x] 2.2 Verificado numa sessão real da extensão: contagem do botão correta (8), clique abre as 8 abas certas (6 por link + Baidu + Lenso), sem duplicar TinEye
- [x] 2.3 axe sem violações na tela "Buscar na web" com o novo layout
- [x] 2.4 `docs/GLOSSARIO-UX.md` atualizado (ícone e nome do botão)
