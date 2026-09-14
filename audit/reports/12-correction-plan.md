# 12. Plano de Correção por Ondas (Correction Plan)

**Documento:** Estratégia de Implementação Incremental e Controlada  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Princípio de Execução:** Não tentar corrigir tudo de uma vez. Implementar por ondas controladas, validando compilação, testes e integridade visual a cada passo.

---

## 🌊 Onda 1 — Estabilidade & Eliminação de Conflitos Críticos (P1)

### Objetivo
Eliminar a guerra de z-index, desmontar os modais legados obsoletos concorrentes e restaurar a liberdade do usuário com fechamento confiável por teclado (`Escape`).

### Tarefas
1. **Desmontagem dos Modais Obsoletos Concorrentes:**
   * **Arquivos Afetados:** [`src/components/LiveSimulator.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LiveSimulator.tsx), [`src/components/LightboxModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LightboxModal.tsx), [`src/components/NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx).
   * **Ação:** Remover as instâncias duplicadas de `ArtStudioModal`, `DevToolsPanel`, `ArtConverterModal`, `AssetTreatmentsModal` e `NexusUnifiedDossierModal`.
   * **Resultado Esperado:** Todas as ações de inspeção e edição passam a abrir exclusivamente a gaveta lateral [`UnifiedInspectorSheet.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/UnifiedInspectorSheet.tsx).
2. **Correção do Atalho Escape e Prevenção de Armadilha de Teclado:**
   * **Arquivos Afetados:** `NexusUnifiedDossierModal.tsx`, `LightboxModal.tsx`, `UnifiedInspectorSheet.tsx`.
   * **Ação:** Implementar listener de janela no nível `capture: true` para fechar os modais imediatamente ao teclar `Escape`.
3. **Harmonização da Escala Lógica de Z-Index:**
   * Definir escala uniforme:
     * `z-30`: Navbar fixa
     * `z-40`: Dock flutuante
     * `z-50`: Unified Inspector Sheet
     * `z-[60]`: Command Palette (⌘K)
     * `z-[70]`: Lightbox Cinema e Nexus Lens Overlay

---

## 🌊 Onda 2 — Clareza Funcional, Resiliência e Integridade de Dados (P1 & P2)

### Objetivo
Garantir que os dados entregues sejam transparentes e confiáveis, contornar bloqueios de CORS em downloads e sincronizar o extrator com novas mídias do feed.

### Tarefas
1. **Fallback Automático de CORS para Downloads em Lote:**
   * **Arquivo Afetado:** [`src/components/NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx).
   * **Ação:** Se o `fetch(src)` do JSZip falhar por restrição de cabeçalho da CDN, rotear automaticamente a requisição para `/api/proxy-media?url=...`.
2. **Sincronismo Reativo do Deep Miner de Comentários:**
   * **Arquivo Afetado:** [`src/components/LiveSimulator.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LiveSimulator.tsx).
   * **Ação:** Disparar `scanSimulatedPage()` logo após o usuário expandir os comentários de um post, fazendo com que avatares e GIFs anexados apareçam instantaneamente no Dock.
3. **Retificação da Rota de Vetorização e Transparência do WebGPU:**
   * **Arquivos Afetados:** [`server.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/server.ts), [`src/services/webGpuEngine.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/services/webGpuEngine.ts).
   * **Ação:** Remover delays simulados enganosos de 800ms e comunicar com honestidade o status experimental de aceleração local com fallback em nuvem.
4. **Desacoplamento do Módulo Filosófico do Laudo Pericial:**
   * **Arquivo Afetado:** [`src/components/NexusUnifiedDossierModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusUnifiedDossierModal.tsx).
   * **Ação:** Remover abas de citações de filósofos de dentro do laudo pericial de mídia, focando o modal exclusivamente em Hash SHA-256, metadados EXIF e entidade canônica Wikipedia.

---

## 🌊 Onda 3 — Design System, Consistência Visual & Landing Page (P2 & P3)

### Objetivo
Padronizar a linguagem visual em torno do design minimalista de alta densidade e restaurar seções informativas valiosas na landing page.

### Tarefas
1. **Unificação Visual Monocromática (Tailwind v4):**
   * Eliminar classes residuais ciano/fúcsia em botões e menus, adotando a paleta neutra com contrastes de alto impacto (`bg-white text-black`, `bg-neutral-900 border-white/10`).
   * Padronizar os raios de borda em `rounded-lg` (botões) e `rounded-2xl` (contêineres).
2. **Reincorporação de Seções Informativas da Landing Page:**
   * **Arquivo Afetado:** [`src/App.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/App.tsx).
   * **Ação:** Incorporar [`FAQSection.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/FAQSection.tsx) e [`HowItWorksSection.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/HowItWorksSection.tsx) antes do rodapé, respondendo dúvidas comuns de usuários sobre compatibilidade MV3 e segurança.
3. **Limpeza de Componentes Órfãos:**
   * Remover ou arquivar componentes descartados sem uso (`WhatIsSection.tsx`, `BrainstormSection.tsx`, `SearchModule.tsx`).

---

## 🌊 Onda 4 — Performance, Acessibilidade & QA (P2 & P3)

### Objetivo
Otimizar o carregamento do bundle de produção, garantir conformidade de acessibilidade e atualizar a suíte de testes.

### Tarefas
1. **Code Splitting Dinâmico no Vite:**
   * **Arquivo Afetado:** [`vite.config.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/vite.config.ts).
   * **Ação:** Configurar `manualChunks` para separar `three`, `lucide-react` e `jszip` em pedaços assíncronos, reduzindo o chunk inicial para menos de 350 kB.
2. **Acessibilidade WCAG 2.2:**
   * Inserir `aria-label` e estados de foco visíveis (`focus-visible:ring-2`) em todos os botões de ícone do Dock e da galeria.
   * Aumentar os alvos de toque para o mínimo ergonômico de 36x36px.
3. **Atualização da Suíte de Testes Unitários:**
   * **Arquivo Afetado:** [`scripts/run-unit-tests.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/scripts/run-unit-tests.ts).
   * **Ação:** Focar 100% dos testes nas operações reais de mídia (SHA-256, pHash, SVGO, Tailwind v4, paleta cromática e filtros de imagem).

---

## 3. Critérios de Conclusão e Validação

A cada onda implementada:
1. `npm run lint` (`tsc --noEmit`) deve passar sem nenhum erro.
2. `npm test` deve passar com 100% de sucesso.
3. `npm run build` deve compilar com redução comprovada de bundle.
4. Navegador real deve validar a ausência de travamentos de z-index e fechamento perfeito via teclado.
