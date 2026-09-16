## Why

Esta é a fase 5 de 5 do redesenho de UX. A auditoria (`audit/reports/20-auditoria-ux-2026-09-15.md`) encontrou estes problemas na landing e no primeiro uso da extensão:

**Topo**
- O título não diz o que o app faz.
- O botão principal não leva a instalar.

**Instalação**
- A instalação sem compactação fica escondida no fim da página.
- Não avisa que a extensão só funciona no computador.
- Não diz que as abas já abertas precisam ser recarregadas.

**Conteúdo**
- Várias seções repetem a mesma mensagem.
- Ainda há promessas de linguagem forense que o produto não entrega, como "custódia" e "perícia".
- Uma classe inválida (`border-neutral-850`) e âncoras que não levam a lugar nenhum.

**Primeiro uso**
- Depois de instalar, a extensão não mostra nada.
- O usuário não sabe onde clicar nem que o atalho é Alt+X.

## What Changes

**Topo**
- Um título que diz o que o app faz: encontrar, baixar e descobrir a origem das imagens e vídeos de qualquer página.
- Um único botão principal, "Instalar".
- Um secundário, "Ver como funciona".

**Instalação**
- Uma seção logo depois do topo, com quatro passos numerados:
  1. Baixar o arquivo.
  2. Abrir `chrome://extensions`.
  3. Ligar o "Modo do desenvolvedor".
  4. "Carregar sem compactação".
- Um aviso para recarregar as abas já abertas.
- Um aviso "Somente no computador (Chrome, Edge, Brave)".

**Conteúdo**
- As seções redundantes viram uma só sobre o que o app faz, com três tarefas: Baixar, Descobrir origem e Investigar a página.
- O FAQ fica curto e responde privacidade, limites e a ausência de chave de IA.
- Saem as promessas forenses.
- As âncoras e classes inválidas são corrigidas.
- A demonstração continua rotulada como fictícia.

**Primeiro uso**
- Página de boas-vindas (`welcome.html`) aberta uma vez, em `chrome.runtime.onInstalled` com `reason === 'install'`.
- Ela ensina, em três passos:
  - fixar o ícone;
  - abrir o painel com Alt+X ou pelo ícone;
  - passar o mouse sobre uma imagem.
- Tem o link "Recarregar abas abertas" e usa o mesmo tema e o mesmo logo da fase 4.

## Impact

**Arquivos alterados**
- Landing: `Hero.tsx`, `Navbar.tsx`, `Footer.tsx`, `FeatureCardsCompact.tsx`, `HowItWorksSection.tsx`, `ImpactStatementsSection.tsx`, `FinalCTASection.tsx`, `FAQSection.tsx`, `ProductShowcaseSection.tsx`, `ExtensionDownloadCenter.tsx`, `BookmarkletSection.tsx`, `App.tsx`.
- Extensão: `extension/background.js` (boas-vindas) e o novo `extension/welcome.html`/`welcome.js`.

**Validação**
- axe na landing nos dois temas.
- Teste de linguagem estendido à landing.
- E2E da página de boas-vindas.
