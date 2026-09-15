## 1. Tema e identidade

- [x] 1.1 `src/index.css`: tema claro por variáveis sob `[data-nx-theme="light"]` (escala neutra, branco, preto, destaques) com contraste AA; fontes do sistema
- [x] 1.2 `useNexusTheme` (Sistema/Escuro/Claro, `nexus_theme`, `prefers-color-scheme`, `storage.onChanged`) e `ThemeSetting`; aplicado em `ExtensionDockApp`
- [x] 1.3 Popup: tema por variáveis CSS, seletor de tema, texto com no mínimo 12 px, logo único
- [x] 1.4 `NexusLogo` (hexágono) no popup, no painel e na landing; sem Google Fonts em `dock.html` e `index.html`; `lang="pt-BR"`

## 2. Tamanhos e paleta

- [x] 2.1 Componentes da extensão: nenhum texto abaixo de 12 px; `ThemeSetting` nas configurações do painel
- [x] 2.2 Interface injetada (`content.js`, `styles.css`): paleta neutra por variáveis, sem slate/ciano/brilhos, texto com no mínimo 12 px
- [x] 2.3 `tests/ux-visual.test.ts` no `npm test`

## 3. Verificação

- [x] 3.1 axe sem violações nos dois temas (grade, tela cheia, Descobrir origem, Investigar, popup); nenhum pedido a Google Fonts
- [x] 3.2 `tsc`, `npm test`, build, E2E de regressão e capturas nos dois temas
