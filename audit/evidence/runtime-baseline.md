# Relatório de Linha de Base de Execução (Runtime Baseline)

**Data:** 13 de Setembro de 2026  
**Ambiente:** Local (Windows 11 / Node.js 22.x / Vite 6.2.3 / Express 4.21.2)  
**Porta:** `http://localhost:3008/`  
**Branch:** `audit/baseline` (Base Commit: `6bd1074`)  

---

## 1. Comandos Executados e Resultados

| Comando | Finalidade | Resultado | Tempo / Código |
| :--- | :--- | :--- | :--- |
| `npm run lint` (`tsc --noEmit`) | Checagem estática de tipos TypeScript | ✅ Sucesso (0 erros de tipagem) | 0 |
| `npm test` (`scripts/run-unit-tests.ts`) | Suíte de testes unitários | ✅ 45 Passou / 0 Falhou | ~9s / 0 |
| `npm run build` | Build Vite frontend + esbuild server CJS | ✅ Sucesso (dist/ gerada) | ~8.9s / 0 |
| `GET /api/health` | Verificação de integridade do backend | ✅ `{"status":"ok","version":"6.5.0","aiEnabled":false}` | HTTP 200 |
| `GET http://localhost:3008/` | Carregamento da página principal | ✅ HTML servido e renderizado | HTTP 200 |

---

## 2. Diagnóstico de Build e Empacotamento

### 2.1 Alertas e Tamanho de Bundle
* **Tamanho do Chunk JS Principal:** `dist/assets/index-CGqiKVPb.js` possui **1.457,47 kB (1.45 MB)** minificado (412.76 kB gzipped).
  * *Causa:* Ausência de code splitting dinâmico (`dynamic import()`). Dependências pesadas como Three.js (0.186.0), Lucide React (0.546.0 com centenas de ícones), Motion (12.x) e JSZip estão compactadas em um único arquivo monolítico.
* **Alertas do esbuild no server.ts:**
  ```text
  ▲ [WARNING] "import.meta" is not available with the "cjs" output format and will be empty [empty-import-meta]
      server.ts:16:74
      server.ts:16:105
      server.ts:16:150
  ```
  O bundle do servidor foi configurado para `--format=cjs`, tornando `import.meta.url` vazio em tempo de execução no Node CJS. Existe fallback com `__dirname` e `process.cwd()`, mas o aviso persiste.

---

## 3. Comportamento Visual e Interativo Observado em Navegador Real

1. **Renderização Inicial (Hero e Landing Page):**
   * O layout carrega em modo escuro com tipografia sans-serif e botões de ação rápida.
   * Navbar sticky com âncoras para seções e alternador de tema (Dark / Light).
   * Screenshots capturadas:
     * `audit/screenshots/hero_section_1789347504332.png`
     * `audit/screenshots/landing_hero_top_1789348062946.png`

2. **Laboratório do Extrator (`#simulator`):**
   * Alternância funcional entre Cenário 01 (Pulse Social) e Cenário 02 (Aura).
   * O Dock Flutuante do Nexus Extractor renderiza sobre o simulador.
   * Seleção em massa ("Selecionar Todas") ativa contadores e badges.
   * Screenshots capturadas:
     * `audit/screenshots/simulator_section_1789347519594.png`
     * `audit/screenshots/dock_all_selected_1789347542713.png`
     * `audit/screenshots/dock_videos_tab_1789347569462.png`
     * `audit/screenshots/scenario_aura_loaded_1789347679224.png`

3. **Modais e Telas Sobrepostas:**
   * **Lightbox / Lupa 20x:** Abre sobre o simulador em tela cheia com ferramentas de espelhamento, negativo, B&W e zoom óptico 20x (`audit/screenshots/lupa_20x_modal_1789347726091.png`).
   * **Dossiê SHA-256:** Abre modal com laudo forense, hash SHA-256 e fontes relacionadas (`audit/screenshots/dossier_modal_1789347827509.png`).
   * **Problema Crítico de Fechamento:** Ao pressionar `Escape`, o modal Dossiê não fechou pelo atalho de teclado global, necessitando clique explícito no botão "Fechar" no rodapé do modal (`audit/screenshots/dossier_closed_confirm_1789347960371.png`).

---

## 4. Limitações de Ambiente Encontradas

1. `GEMINI_API_KEY`: Não configurada no ambiente local (`aiEnabled: false`). Todas as chamadas de IA operam em modo fallback heurístico.
2. Extensão Chrome MV3: A extensão está compilada em `/extension`, mas a interceptação real em abas externas requer carregamento manual via `chrome://extensions` em Modo Desenvolvedor.
