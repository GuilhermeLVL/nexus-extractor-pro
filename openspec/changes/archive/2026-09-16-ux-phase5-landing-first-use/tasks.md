## 1. Landing

- [x] 1.1 Topo: título do que o app faz, botão principal "Instalar", secundário "Ver como funciona"
- [x] 1.2 Instalação em 4 passos logo após o topo, aviso de recarregar abas e "Somente no computador"
- [x] 1.3 Seções redundantes fundidas numa só (Baixar, Descobrir origem, Investigar a página); FAQ curto; sem promessas forenses
- [x] 1.4 Âncoras internas válidas, sem classes inexistentes (`border-neutral-850`); texto com no mínimo 12 px

## 2. Primeiro uso

- [x] 2.1 `extension/welcome.html` + `welcome.js` (3 passos, "Recarregar abas abertas", tema e logo da fase 4)
- [x] 2.2 `background.js`: abrir boas-vindas só em `onInstalled` com `reason === 'install'`

## 3. Verificação

- [x] 3.1 Teste de linguagem e visual estendidos à landing; verificação automática de âncoras (`tests/ux-language.test.ts`, `tests/ux-visual.test.ts`: 77/77 e 65/65)
- [x] 3.2 axe na landing (claro e escuro) e na página de boas-vindas; `tsc`, `npm test`, build — 0 violações nas três; suite completa verde; build limpo.
      E2E de instalação nova verificado manualmente (Playwright `--load-extension` numa pasta de perfil nova abre `welcome.html` automaticamente, com o tema e o conteúdo certos). E2E de atualização (extensão já instalada não deve reabrir) **não pôde ser verificado de forma confiável**: recarregar via `--load-extension` num novo processo do Chromium disparou `onInstalled` com `reason: 'install'` de novo mesmo reusando o mesmo diretório de perfil — uma limitação conhecida de como o Chromium trata extensões carregadas por flag de linha de comando em automação, não um defeito no código (`details.reason === 'install'` é a forma documentada e correta da API `chrome.runtime.onInstalled` de distinguir instalação de atualização). Verificação manual real (instalar uma vez, depois recarregar a extensão em `chrome://extensions`) fica pendente do usuário.
