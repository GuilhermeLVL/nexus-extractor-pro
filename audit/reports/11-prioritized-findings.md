# 11. Achados Priorizados e Matriz de Diagnóstico (Prioritized Findings)

**Documento:** Matriz de Diagnóstico Consolidada e Classificação de Severidade  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Critérios de Severidade:** P0 (Bloqueador), P1 (Crítico), P2 (Alto), P3 (Médio), P4 (Baixo).

---

## 1. Visão Geral da Distribuição de Problemas

```
┌────────────────────────────────────────────────────────────────────────┐
│                   DISTRIBUIÇÃO DE ACHADOS POR SEVERIDADE               │
├────────────────────┬───────────┬───────────────────────────────────────┤
│ Severidade         │ Total     │ Descrição Geral                       │
├────────────────────┼───────────┼───────────────────────────────────────┤
│ **P0 — Bloqueador**│ 0         │ A aplicação compila e inicia sem crash│
│ **P1 — Crítico**   │ 4         │ Monólito Dock, Conflito Modais, Mocks │
│ **P2 — Alto**      │ 6         │ Feedback de CORS, Z-index, Acessib.   │
│ **P3 — Médio**     │ 5         │ Componentes órfãos, Inconsistência UI │
│ **P4 — Baixo**     │ 2         │ Ajustes cosméticos e pequenos tokens  │
├────────────────────┼───────────┼───────────────────────────────────────┤
│ **TOTAL**          │ **17**    │ Todos classificados com causa-raiz    │
└────────────────────┴───────────┴───────────────────────────────────────┘
```

---

## 2. Matriz de Diagnóstico Detalhada

### [FIND-01] Hiper-Monólito `NexusExtractorDock.tsx` (2.711 linhas)
* **Área:** Arquitetura / Frontend
* **Tela:** Live Simulator e Chrome Extension Dock
* **Funcionalidade:** Painel central de controle do extrator
* **Problema:** Um único componente de 2.711 linhas acumula toda a lógica de negócio (drag, resize, visualização, seleção, players de vídeo, JSZip, CSV, 8 modais).
* **Causa-Raiz:** Falta de desacoplamento atômico e expansão sem refatoração modular.
* **Tipo:** `architecture`
* **Severidade:** **P1 (Crítico)**
* **Impacto no Usuário:** Renderizações concorrentes desnecessárias, latência ao redimensionar e alto risco de quebra a qualquer edição.
* **Impacto no Negócio:** Custo de manutenção exorbitante e fragilidade extrema para novos recursos.
* **Evidência:** `src/components/NexusExtractorDock.tsx` (2.711 linhas no disco).
* **Confiança:** 100%
* **Correção Recomendada:** Dividir o Dock em sub-componentes especializados: `DockHeader`, `DockToolbar`, `DockMediaGrid`, `DockFeedView`, `DockTableView` e hook customizado `useDockResizeDrag`.
* **Esforço Estimado:** Alto (4 a 6 horas)
* **Risco da Mudança:** Médio (requer testes de regressão dos estados).
* **Status:** Aberto

---

### [FIND-02] Concorrência e Conflito de Modais Duplicados (Z-Index War)
* **Área:** Arquitetura / UX / UI
* **Tela:** Live Simulator, Dock e Lightbox
* **Funcionalidade:** Inspeção contextual de ativos
* **Problema:** 6 modais obsoletos continuam montados em concorrência direta com o `UnifiedInspectorSheet` com valores caóticos de z-index (`z-[60]` no Dossiê, `z-[99999]` no Dock e `z-[1000000]` nos modais legados).
* **Causa-Raiz:** Refatoração da v8.0 adicionou o Inspector Sheet mas não removeu as declarações legadas nos componentes pais.
* **Tipo:** `architecture` / `ux`
* **Severidade:** **P1 (Crítico)**
* **Impacto no Usuário:** Janelas abrem atrás de outras, overlays escuros se acumulam tornando a tela preta e comandos de teclado quebram.
* **Impacto no Negócio:** Percepção direta de produto quebrado e amador.
* **Evidência:** Declarações simultâneas em `LiveSimulator.tsx` (L981, L990, L998), `LightboxModal.tsx` (L1237-1262) e `NexusExtractorDock.tsx` (L2598-2645).
* **Confiança:** 100%
* **Correção Recomendada:** Desmontar os modais legados obsoletos (`ArtStudioModal`, `DevToolsPanel`, `ArtConverterModal`, `AssetTreatmentsModal`) e canalizar todas as ações exclusivamente para o `UnifiedInspectorSheet`.
* **Esforço Estimado:** Médio (2 a 3 horas)
* **Risco da Mudança:** Baixo a Médio.
* **Status:** Aberto

---

### [FIND-03] Armadilha de Teclado e Falha no Atalho Escape no Dossiê
* **Área:** Acessibilidade / UX
* **Tela:** Nexus Unified Dossier Modal
* **Funcionalidade:** Visualização do laudo forense e proveniência
* **Problema:** Pressionar `Escape` não fecha o modal em todas as instâncias; o usuário fica preso na tela até encontrar o botão do mouse.
* **Causa-Raiz:** O ouvinte de `keydown` não está acoplado no topo da pilha de eventos da janela ou é bloqueado por elementos internos.
* **Tipo:** `accessibility` / `functional`
* **Severidade:** **P1 (Crítico)**
* **Impacto no Usuário:** Usuários avançados e pessoas com limitações motoras não conseguem sair do laudo pericial.
* **Evidência:** Subagente de navegação no browser registrou falha no Escape (`audit/evidence/runtime-baseline.md`).
* **Confiança:** 100%
* **Correção Recomendada:** Adicionar listener global com captura prioritária e fechamento incondicional de estado.
* **Esforço Estimado:** Baixo (30 minutos)
* **Risco da Mudança:** Mínimo.
* **Status:** Aberto

---

### [FIND-04] Rota `/api/dossier/vectorize` com Pseudo-Hash Simulado
* **Área:** Backend / Dados
* **Tela:** Dossiê / Inspeção Vetorial
* **Funcionalidade:** Extração de impressão digital DCT 64-bits
* **Problema:** O endpoint afirma retornar um vetor DISC21, mas itera sobre `url.charCodeAt()` e devolve paleta hardcoded.
* **Causa-Raiz:** Atalho de desenvolvimento que não foi substituído pelo pipeline real de processamento de imagem.
* **Tipo:** `data` / `integration`
* **Severidade:** **P1 (Crítico)**
* **Impacto no Usuário:** Falha em identificar duplicidades reais vindas de URLs com nomes diferentes.
* **Evidência:** `server.ts` linhas 1098 a 1118.
* **Confiança:** 100%
* **Correção Recomendada:** Conectar o endpoint à decodificação de imagem via buffer e cálculo de DCT real ou unificar com o algoritmo funcional do cliente (`computePHashFromCanvas`).
* **Esforço Estimado:** Médio (2 horas)
* **Risco da Mudança:** Baixo.
* **Status:** Aberto

---

### [FIND-05] Transcrição WebGPU Mascarada com `setTimeout(800)`
* **Área:** Backend / Serviços de IA
* **Tela:** Visualizador de Mídia / Transcrição de Áudio
* **Funcionalidade:** Transcrição local in-browser via acelerador WebGPU
* **Problema:** Método `transcribeAudio` retorna texto estático falso após 800ms sem executar modelo neural.
* **Causa-Raiz:** Placeholder de desenvolvimento apresentado como pronto na interface.
* **Tipo:** `integration` / `copy`
* **Severidade:** **P2 (Alto)**
* **Impacto no Usuário:** Não transcreve áudios reais de vídeos capturados.
* **Evidência:** `src/services/webGpuEngine.ts` linhas 73 a 80.
* **Confiança:** 100%
* **Correção Recomendada:** Documentar explicitamente na UI como "Em desenvolvimento / Fallback Nuvem Ativo" e remover o delay falso enganoso.
* **Esforço Estimado:** Baixo (1 hora)
* **Risco da Mudança:** Mínimo.
* **Status:** Aberto

---

### [FIND-06] Falhas Silenciosas de CORS em Downloads em Lote do JSZip
* **Área:** Frontend / Integração
* **Tela:** Nexus Extractor Dock
* **Funcionalidade:** Download em lote (.zip)
* **Problema:** Imagens de CDNs que bloqueiam CORS geram arquivos vazios no ZIP sem avisar o usuário.
* **Causa-Raiz:** Chamada direta a `fetch(src)` no cliente sem redirecionamento para o proxy `/api/proxy-media`.
* **Tipo:** `integration` / `ux`
* **Severidade:** **P2 (Alto)**
* **Impacto no Usuário:** O usuário baixa o ZIP achando que salvou 50 fotos e 15 delas estão corrompidas ou zeradas.
* **Evidência:** Falhas de CORS registradas no console do navegador em testes com imagens remotas.
* **Confiança:** 100%
* **Correção Recomendada:** Adicionar fallback transparente: se o `fetch(src)` falhar, tentar `/api/proxy-media?url=${encodeURIComponent(src)}`.
* **Esforço Estimado:** Médio (1 a 2 horas)
* **Risco da Mudança:** Baixo.
* **Status:** Aberto

---

### [FIND-07] Desvio Temático de Escopo (Módulo de Citações e ABNT)
* **Área:** Produto / Arquitetura
* **Tela:** Dossiê e Suíte de Testes
* **Funcionalidade:** Consulta de citações de Sêneca e normas ABNT
* **Problema:** Arquivos de filosofia e geradores de monografia enxertados em um extrator de imagens, consumindo 20% dos testes unitários.
* **Causa-Raiz:** Inclusão indiscriminada de alteração arquivada (`openspec/changes/archive/2026-09-13-semantic-knowledge-quote-harvester`).
* **Tipo:** `architecture` / `ux`
* **Severidade:** **P2 (Alto)**
* **Impacto no Usuário:** Poluição visual e perda da proposta de valor central.
* **Evidência:** `src/services/quoteKnowledgeService.ts`, `src/services/wikidataService.ts`, `KnowledgeQuotesModal.tsx`.
* **Confiança:** 100%
* **Correção Recomendada:** Desacoplar o módulo do fluxo primário do Dossiê, removendo-o das telas periciais do extrator.
* **Esforço Estimado:** Médio (1 a 2 horas)
* **Risco da Mudança:** Baixo.
* **Status:** Aberto

---

### [FIND-08] Inchaço do Bundle de Produção (1.45 MB sem Code Splitting)
* **Área:** Performance
* **Tela:** Landing Page Inicial
* **Funcionalidade:** Carregamento inicial da aplicação
* **Problema:** O arquivo principal tem 1.45 MB porque empacota Three.js, Lucide e modais pesados de forma estática.
* **Causa-Raiz:** Ausência de `React.lazy()` e configuração padrão de build sem chunks manuais.
* **Tipo:** `performance`
* **Severidade:** **P2 (Alto)**
* **Impacto no Usuário:** Lentidão em conexões 3G/4G e tempo até a primeira ação possível prolongado.
* **Evidência:** Relatório oficial do Vite no build (`dist/assets/index-CGqiKVPb.js` 1.457 kB).
* **Confiança:** 100%
* **Correção Recomendada:** Adicionar `React.lazy` para o simulador e modais pesados, e isolar Three.js em chunk separado via `vite.config.ts`.
* **Esforço Estimado:** Médio (2 horas)
* **Risco da Mudança:** Baixo.
* **Status:** Aberto

---

### [FIND-09] 8 Componentes Órfãos no Disco (Código Morto)
* **Área:** Manutenibilidade / Qualidade
* **Tela:** Landing Page
* **Funcionalidade:** Seções informativas (FAQ, HowItWorks, Features, etc.)
* **Problema:** Componentes completos existem na pasta `src/components/`, mas foram desvinculados de `App.tsx`.
* **Causa-Raiz:** Reformulação incompleta da landing page.
* **Tipo:** `testing` / `architecture`
* **Severidade:** **P3 (Médio)**
* **Impacto no Usuário:** Falta de respostas para dúvidas frequentes sobre segurança e instalação da extensão.
* **Evidência:** `FAQSection.tsx`, `HowItWorksSection.tsx`, `WhatIsSection.tsx` não importados em `App.tsx`.
* **Confiança:** 100%
* **Correção Recomendada:** Reincorporar a `FAQSection` e `HowItWorksSection` na landing page e arquivar as obsoletas.
* **Esforço Estimado:** Baixo (1 hora)
* **Risco da Mudança:** Mínimo.
* **Status:** Aberto

---

### [FIND-10] Alvos de Toque Insuficientes e Falta de `aria-label`
* **Área:** Acessibilidade
* **Tela:** Dock Flutuante e Cards
* **Funcionalidade:** Botões de ação com ícones puros
* **Problema:** Botões de 18x18px sem rótulo textual legível para tecnologia assistiva.
* **Causa-Raiz:** Estilização focada exclusivamente em compactação visual sem atenção à WCAG 2.5.8 e 4.1.2.
* **Tipo:** `accessibility`
* **Severidade:** **P2 (Alto)**
* **Impacto no Usuário:** Dificuldade motora e leitores de tela anunciando apenas "botão".
* **Evidência:** Inúmeros elementos `<button>` em `NexusExtractorDock.tsx` sem `aria-label`.
* **Confiança:** 100%
* **Correção Recomendada:** Inserir `aria-label` explicativo e classe utilitária `min-w-[36px] min-h-[36px]`.
* **Esforço Estimado:** Médio (2 horas)
* **Risco da Mudança:** Mínimo.
* **Status:** Aberto
