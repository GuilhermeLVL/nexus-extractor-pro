## Why

Fase 4 de 5 do redesenho de UX. Decisão do usuário em 2026-09-15: "Escuro neutro + tema claro". A auditoria (`audit/reports/20-auditoria-ux-2026-09-15.md`, P6 e P7) e as medições de 2026-09-15 mostraram os problemas abaixo.

**Texto pequeno**
- A interface da extensão usa 29 textos de 9 px, 203 de 10 px e 189 de 11 px.
- A interface injetada (`content.js`, `styles.css`) e o popup somam 50 declarações abaixo de 12 px.

**Tema único e cores soltas**
- Só existe tema escuro, com cerca de 1.500 classes de paleta fixa (`zinc`, `neutral`).
- Os tokens `nx-*` quase não são usados nos componentes da extensão.
- A interface injetada tem cores fora da paleta: slate, ciano, âmbar decorativo e brilhos.

**Identidade inconsistente**
- Três logos: hexágono no ícone do Chrome, estrela no popup e camadas na landing.
- Três famílias de fonte (Syne, Plus Jakarta Sans, JetBrains Mono), carregadas do Google Fonts toda vez que o painel abre em qualquer site. Isso é uma chamada de rede para um terceiro e falha sem conexão.
- `index.html` declara `lang="en"`.

## What Changes

**Tipografia**
- Texto da interface da extensão com no mínimo 12 px: painel, Investigar, modais, detalhes, tela cheia, ferramentas, popup e interface injetada.
- Um teste impede a volta de tamanhos menores.

**Tema claro**
- Três opções: "Sistema" (padrão, segue `prefers-color-scheme`), "Escuro" e "Claro". A escolha fica em `chrome.storage.local` (`nexus_theme`) e vale para o painel, os modais e o popup.
- O tema claro redefine a escala neutra, o branco, o preto e os tons de destaque por variáveis CSS sob `[data-nx-theme="light"]`. As classes existentes ficam como estão; o Tailwind v4 já emite `var(--color-*)`, inclusive nas opacidades via `color-mix`.
- Contraste AA (4,5:1 no texto e 3:1 em componentes) nos dois temas.

**Interface injetada**
- A barra sobre a mídia, o recorte, o painel de origem, o HUD de vídeo e o botão de importar usam uma única paleta neutra, por variáveis CSS.
- Saem slate, ciano, âmbar decorativo, brilhos e degradês. O âmbar fica só para aviso, o vermelho só para erro e o verde só para sucesso.

**Identidade**
- Um único logo, o hexágono do ícone do Chrome, como componente SVG reutilizado no popup, no painel e na landing.
- Fontes do sistema (`system-ui` e `ui-monospace`) na extensão e na landing, sem Google Fonts.
- `lang="pt-BR"` no `index.html`.

## Impact

- `src/index.css` (tokens e tema claro), `extension/dock.html`, `index.html`, `extension/popup.html` e `extension/popup.js`.
- Novos `src/hooks/useNexusTheme.ts`, `src/components/ThemeSetting.tsx` e `src/components/NexusLogo.tsx`.
- `src/extension/ExtensionDockApp.tsx`, componentes da extensão (tamanhos de texto) e `extension/content.js`/`extension/styles.css` (paleta injetada).
- Novo `tests/ux-visual.test.ts`. Validação: axe nos dois temas e E2E de regressão.
