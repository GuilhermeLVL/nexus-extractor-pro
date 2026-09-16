## Why

O usuário revisou a tela "Investigar mídia" (a aba "Buscar na web", componente `WebSearchActions`) e pediu mais destaque para a busca reversa: mais buscadores, a garantia de que todos já recebem a imagem apontada sem esforço do usuário, e um botão único para abrir todos de uma vez, em vez de precisar clicar em cada um.

Hoje a tela já abre 4 buscadores por link direto (Google Lens, TinEye, Yandex, Bing) com um botão "Buscar na web", mais um botão separado para enviar o arquivo a 3 buscadores que exigem upload (TinEye, Baidu, Lenso) — dois botões, com TinEye duplicado entre eles. Achar um buscador específico exige lembrar em qual dos dois grupos ele está.

## What Changes

**Mais buscadores por link direto**
- SauceNAO e IQDB (achar a fonte original de arte/anime/manga) entram no mesmo esquema dos 4 já existentes: a URL da imagem vai direto no link, a extensão só abre a aba.

**Um botão único: "Buscar em todos"**
- Substitui os dois botões separados. Um clique abre os 6 buscadores por link direto E, na extensão, também aciona o envio de arquivo para Baidu e Lenso (sem duplicar TinEye, que já abriu por link). Mostra a contagem total de buscadores que vai abrir.
- Quando a imagem não tem link público (recorte/embutida), abre só os 3 de envio de arquivo (TinEye, Baidu, Lenso), já que o link direto não é possível nesse caso.

**Cada buscador também abre sozinho**
- A lista "Ou abra só um buscador" ganha os 8 num grid único — os 6 por link (com ícone de abrir em nova aba) e Baidu/Lenso por envio de arquivo (com ícone de envio), lado a lado, sem esconder os que exigem upload atrás de um botão separado.

**Fora de escopo, declarado**
- Nenhum novo buscador de reconhecimento facial (PimEyes, FaceCheck): continuam nunca automatizados.
- Nenhuma aceitação automática de termos de uso (Lenso continua exigindo isso manualmente do usuário).

## Impact

- `src/components/dossier/WebSearchActions.tsx`: redesenho do layout (botão único em destaque + grid unificado de 8), `onUploadSearch` ganha parâmetro opcional de lista de engines.
- `src/services/liveOsintHarvester.ts`: `buildReverseSearchLinks` ganha `sauceNao` e `iqdb`.
- `extension/background.js`: `OPEN_ASSISTED_SEARCH` ganha os alvos `saucenao` e `iqdb`.
- `src/components/NexusUnifiedDossierModal.tsx`: `handleUploadSearch` passa a aceitar a lista de engines.
- `docs/GLOSSARIO-UX.md`: "Buscar na web" (o botão) renomeado para "Buscar em todos"; a aba continua se chamando "Buscar na web" (categoria mais ampla, não o botão específico).
