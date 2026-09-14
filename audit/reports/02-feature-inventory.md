# 02. Inventário de Telas e Funcionalidades (Feature Inventory)

**Documento:** Inventário Estrutural e Funcional Detalhado  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Artefato Complementar:** [`audit/inventory/feature-matrix.csv`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/audit/inventory/feature-matrix.csv)  

---

## 1. Escopo do Inventário

O inventário cobre todas as superfícies da aplicação web, do laboratório simulado e da extensão Chrome Manifest V3:
* **7 Seções de Página** (Landing Page e Simulador)
* **8 Modais e Overlays de Interface**
* **1 Painel Retrátil Unificado (Unified Inspector)**
* **4 Superfícies da Extensão Chrome** (Popup, Content Script In-Page, Background Worker e Offscreen Document)
* **40 Funcionalidades Catalogadas**

---

## 2. Inventário de Superfícies & Telas

### Tela 01: Landing Page & Hero Section
* **Rota / Âncora:** `/` (Topo)
* **Acesso:** Público
* **Componentes Principais:** [`Navbar.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/Navbar.tsx), [`Hero.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/Hero.tsx), [`ScrollNavigationDirector.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/ScrollNavigationDirector.tsx)
* **Objetivo do Usuário:** Entender o propósito do produto, iniciar onboarding guiado ou saltar diretamente para o simulador prático.
* **Funcionalidades Disponíveis:**
  * Alternador de tema monocromático Dark/Light com persistência via `localStorage`.
  * Barra de progresso de scroll horizontal no topo da janela.
  * CTA Primário com micro-interações direcionando para `#simulator`.
  * Botão de acionamento do guia rápido de primeiro valor.
* **Status Comprovado:** ✅ **Confirmado funcionando.** Transições visuais suaves, layout responsivo e navegação ancorada sem falhas.

---

### Tela 02: Demonstração dos 4 Fluxos (Product Showcase)
* **Rota / Âncora:** `#showcase`
* **Acesso:** Público
* **Componentes Principais:** [`ProductShowcaseSection.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/ProductShowcaseSection.tsx)
* **Objetivo do Usuário:** Comparar os quatro perfis de uso (Usuário Geral, Investigador OSINT, Engenheiro Frontend/AI e Artista/Designer).
* **Funcionalidades Disponíveis:**
  * Abas interativas de alternância entre os 4 perfis.
  * Mockup em alta definição dos recursos de cada perfil.
  * Lista de atalhos e benefícios específicos por persona.
* **Status Comprovado:** ✅ **Confirmado funcionando.** Excelente acabamento visual e tipografia editorial.

---

### Tela 03: Laboratório Vivo (Live Simulator)
* **Rota / Âncora:** `#simulator`
* **Acesso:** Público / Interativo
* **Componentes Principais:** [`LiveSimulator.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LiveSimulator.tsx), [`simulatedSites.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/data/simulatedSites.ts)
* **Objetivo do Usuário:** Experimentar o extrator em tempo real em um ambiente de página web simulada de alta fidelidade.
* **Funcionalidades Disponíveis:**
  * Seletor de 6 cenários web: Pulse Social (Instagram/X), E-commerce Aura, Portfólio Dribbble, ArtStation Concept, Portal de Notícias e Chronos OSINT Lab.
  * Deep Miner de Feed: expansão de comentários aninhados com resgate de avatares e GIFs anexos.
  * Botões de ação rápida sobre cada card de mídia (Dossiê, Recorte Nexus Lens e Download individual).
* **Status Comprovado:** ⚠️ **Funciona com mock.** A simulação do DOM é rica e interativa, mas todos os dados são fixtures estáticas locais. Falta comunicação explícita de que se trata de uma demonstração.

---

### Tela 04: Nexus Extractor Dock (O Painel Central)
* **Localização:** Montado dentro de `#simulator` e injetado via Iframe na extensão.
* **Componente Principal:** [`NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx) (2.711 linhas)
* **Objetivo do Usuário:** Filtrar, selecionar, inspecionar e baixar lotes de arquivos de mídia encontrados na página.
* **Funcionalidades Disponíveis:**
  * Arraste livre pelo cabeçalho e redimensionamento pelas bordas (`s`, `e`, `se`).
  * 3 Modos de visualização: Galeria visual, Feed contínuo com player e Tabela analítica.
  * 4 Perfis de trabalho (Usuário, Artista, Dev, Pesquisador).
  * Filtros por tipo (Todas, Vídeos, Imagens, SVGs, Áudio) e filtros avançados (4K, FHD, proporção 16:9/9:16/1:1, matiz cromático).
  * Barra de busca textual instantânea.
  * Seleção em massa com contadores dinâmicos.
  * Download em lote empacotado em `.zip` via JSZip in-memory.
  * Desduplicação visual por pHash (distância Hamming ≤ 5).
  * Exportação de planilha `.csv` e manifesto `.json`.
* **Status Comprovado:** ⚠️ **Funcional, porém hiper-monolítico e com conflitos de estado.** O componente agrupa regras de negócio excessivas em 2.711 linhas, gerando lentidão e acoplamento.

---

### Tela 05: Unified Inspector Sheet (Painel Lateral Contextual)
* **Localização:** Gaveta lateral retrátil disparada pelo Dock.
* **Componente Principal:** [`UnifiedInspectorSheet.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/UnifiedInspectorSheet.tsx)
* **Objetivo do Usuário:** Inspecionar e transformar um ativo selecionado sem abrir modais intrusivos.
* **Funcionalidades Disponíveis:**
  * Cálculo em tempo real do hash SHA-256 do ativo.
  * Sanitização vetorial SVGO com geração do componente React (JSX).
  * Conversor de estilos computados para classes Tailwind CSS v4.
  * Extração de paleta cromática de 5 tons dominantes em HEX e HSL.
  * Conversor WebP para PNG/JPEG.
  * Visualizador de metadados contextuais (autor, data, links).
  * Gerador de Google Dorks para busca reversa e link de arquivamento no Wayback Machine.
* **Status Comprovado:** ⚠️ **Funciona parcialmente.** O componente funciona, mas convive com 5 modais legados obsoletos montados em concorrência, o que gera duplicidade de chamadas.

---

### Tela 06: Lightbox Cinema & Lupa Óptica 20x
* **Localização:** Modal em tela cheia disparado ao clicar em qualquer miniatura.
* **Componente Principal:** [`LightboxModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LightboxModal.tsx)
* **Objetivo do Usuário:** Visualizar mídias em escala 1:1 com controles periciais.
* **Funcionalidades Disponíveis:**
  * Lupa óptica de zoom contínuo de até 20x sobre o cursor.
  * Filtros ópticos em tempo real: Inversão de Cores (Negativo), Escala de Cinza, Alto Contraste e Espelhamento Horizontal.
  * Navegação por setas laterais e teclado (`ArrowLeft`, `ArrowRight`).
* **Status Comprovado:** ✅ **Confirmado funcionando.** Experiência visual imersiva e de alta precisão.

---

### Tela 07: Nexus Lens Overlay (Recorte Cirúrgico de Tela)
* **Localização:** Camada de recorte disparada por `Alt + S` ou botão de tesoura.
* **Componente Principal:** [`NexusLensOverlay.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusLensOverlay.tsx)
* **Objetivo do Usuário:** Selecionar uma área retangular de qualquer página para gerar um laudo de proveniência visual.
* **Funcionalidades Disponíveis:**
  * Retículo de mira com medição de dimensões em pixels em tempo real.
  * Recorte via Canvas nativo em `data:image/png;base64`.
  * Disparo automático do modal de Dossiê pericial com o recorte gerado.
* **Status Comprovado:** ✅ **Confirmado funcionando.** Interação rápida e recorte preciso.

---

### Tela 08: Nexus Unified Dossier Modal (Laudo OSINT)
* **Localização:** Modal pericial disparado pelo Nexus Lens ou pelo botão "Dossiê".
* **Componente Principal:** [`NexusUnifiedDossierModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusUnifiedDossierModal.tsx)
* **Objetivo do Usuário:** Obter prova de autenticidade, proveniência e entidade canônica de uma imagem.
* **Funcionalidades Disponíveis:**
  * Hash SHA-256 criptográfico para cadeia de custódia forense.
  * Identificação de entidade canônica via Wikipedia REST API.
  * Consulta de metadados EXIF e dimensões nativas.
  * Abas com Citações e Paralelos Conceituais (módulo estoico).
* **Status Comprovado:** ⚠️ **Funciona com inconsistência de UX.** O modal abre com alta densidade de dados, mas não responde ao fechamento por tecla `Escape` (conforme verificado pelo subagente de navegação) e mistura citações filosóficas em um relatório pericial.

---

### Tela 09: Extensão Chrome Manifest V3 (Popup & Injeção)
* **Localização:** Diretório [`extension/`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension)
* **Componentes Principais:** [`popup.html`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension/popup.html), [`popup.js`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension/popup.js), [`content.js`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension/content.js), [`background.js`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/extension/background.js)
* **Objetivo do Usuário:** Operar o extrator diretamente sobre qualquer site aberto no navegador.
* **Funcionalidades Disponíveis:**
  * Menu popup dark theme com toggle PRO e botões 2x2 (Modo Sniper, Deep Miner, Video Reactor e Foco).
  * Atalho global `Alt + X` para abertura não intrusiva do Dock.
  * Sniffer de manifestos `.m3u8` em segundo plano pelo Service Worker.
  * HUD de vídeo acoplado (`UniversalVideoController`) com controle frame a frame (-1f/+1f) e áudio boost de 300%.
* **Status Comprovado:** ⚠️ **Funcional, porém dependente de instalação manual.** O código compilado está pronto em `/extension`, mas a interceptação em abas externas requer carregamento em modo desenvolvedor no navegador.

---

## 3. Matriz Consolidada de Cobertura

| Categoria | Total de Recursos | Funcionando 100% | Funciona com Restrição/Mock | Quebrado / Simulado Falso | Código Morto / Órfão |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Landing Page & Navegação** | 8 | 8 (100%) | 0 | 0 | 0 |
| **Simulador & Extração** | 12 | 8 (67%) | 3 (25%) | 1 (8%) | 0 |
| **Perfis de Especialistas** | 10 | 7 (70%) | 2 (20%) | 1 (10%) | 0 |
| **Extensão Chrome MV3** | 6 | 4 (67%) | 2 (33%) | 0 | 0 |
| **Componentes Descartados** | 8 | 0 (0%) | 0 | 0 | 8 (100%) |
| **TOTAL GERAL** | **44** | **27 (61%)** | **7 (16%)** | **2 (5%)** | **8 (18%)** |
