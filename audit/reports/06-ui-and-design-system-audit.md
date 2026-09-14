# 06. Auditoria de UI e Design System (UI & Design System Audit)

**Documento:** Auditoria de Consistência Visual, Tokens de Estilo e Design System  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Stack de Estilização:** Tailwind CSS v4.1.14 (`@tailwindcss/vite`) + Lucide React  

---

## 1. Diagnóstico do Design System Atual

O aplicativo demonstra uma intenção clara de migração para um design **monocromático de alta densidade** inspirado nos padrões Raycast e Linear (preto profundo, cinza grafite, bordas sutis `border-white/10` e tipografia nítida).

No entanto, a auditoria identificou **vestígios de três fases visuais distintas convivendo no mesmo código**:
1. **Fase 1 (Legada / Cyberpunk):** Gradientes em ciano e fúcsia (`from-cyan-500 to-blue-600`, `shadow-cyan-500/25`, `text-fuchsia-400`).
2. **Fase 2 (Intermediária / Slate):** Cores hardcoded da paleta slate do Tailwind (`bg-slate-900`, `border-slate-800`).
3. **Fase 3 (Atual / Monocromática):** Paleta zinc/neutral (`bg-neutral-950`, `bg-zinc-900`, `border-white/10`, texto branco e contrastes puros).

---

## 2. Inconsistências Críticas Encontradas

### 2.1 Cores Hardcoded e Fragmentação de Paletas
* No arquivo [`src/components/NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx), coexistem classes da família `zinc` e da família `neutral`:
  * Linha 954: `bg-neutral-900/95`
  * Linha 2026: `bg-zinc-900/90`
  * Linha 2046: `text-cyan-400`
  * Linha 2054: `text-blue-400`
  * Linha 2062: `text-emerald-400`
* No arquivo [`extension/content.js`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension/content.js), estilos embutidos declaram cores hexadecimais arbitrárias não-tokenizadas:
  * `#0a0c10`, `rgba(5, 7, 12, 0.85)`, `rgba(255, 255, 255, 0.14)`.
* **Impacto:** Variação perceptível no tom de fundo entre diferentes janelas flutuantes e modais.

### 2.2 Inconsistência de Raios de Borda (*Border Radius*)
* O sistema mistura 4 convenções diferentes de arredondamento para o mesmo tipo de elemento (botões e inputs):
  * `rounded-md` (6px) em botões secundários do Dock.
  * `rounded-xl` (12px) em botões de ação e itens da Command Palette.
  * `rounded-2xl` (16px) em contêineres de cartões e modais.
  * `rounded-full` em badges e seletores de tag.
* **Proposta de Padronização:**
  * Componentes interativos pequenos (botões, inputs, tabs): `rounded-lg` (8px).
  * Cards, painéis flutuantes e modais: `rounded-2xl` (16px).
  * Badges e contadores: `rounded-full`.

### 2.3 Tipografia e Famílias de Fontes
* A tipografia principal utiliza `font-sans` (Inter/System fallback) e `font-mono` (Geist Mono/JetBrains Mono fallback para dados forenses e contadores).
* **Problema Encontrado:** Em alguns modais como [`KnowledgeQuotesModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/KnowledgeQuotesModal.tsx), foram introduzidas fontes serifadas (`font-serif`) para citações literárias, quebrando a estética minimalista e técnica do extrator.
* **Proposta:** Restringir estritamente a aplicação a duas famílias: `font-sans` (interface, labels, títulos) e `font-mono` (hashes, métricas, dimensões, atalhos de teclado).

### 2.4 Hierarquia de Botões (Button Variants)
Atualmente existem mais de 8 estilos distintos de botões para ações primárias e secundárias.
* **Tabela de Unificação Proposta:**

| Variante | Propósito | Padrão Tailwind Recomendado |
| :--- | :--- | :--- |
| **Primary** | Ação principal (Baixar ZIP, Concluir) | `bg-white text-black hover:bg-neutral-200 font-semibold shadow-sm transition-all active:scale-[0.98]` |
| **Secondary** | Ações de apoio (Filtrar, Inspecionar) | `bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-white/10 transition-colors` |
| **Ghost** | Ações utilitárias (Fechar, Voltar) | `text-neutral-400 hover:text-white hover:bg-white/5 transition-colors` |
| **Destructive / Stop** | Parar robô, limpar lista | `bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30 transition-colors` |

---

## 3. Plano de Unificação do Design System

1. **Tokens Centrais em [`src/index.css`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/index.css):**
   * Definir as variáveis semânticas de superfície, borda e texto sob a especificação do Tailwind v4 (`@theme`).
2. **Eliminação de Classes Legadas de Cor Neon:**
   * Substituir gradientes ciano/azul por acabamentos monocromáticos foscos com detalhes sutis em cinza acetinado.
3. **Harmonização do Shadow DOM da Extensão:**
   * Alinhar as classes de [`extension/styles.css`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension/styles.css) com os tokens exatos do frontend React para garantir que o Dock embutido na extensão seja visualmente idêntico ao do simulador web.
