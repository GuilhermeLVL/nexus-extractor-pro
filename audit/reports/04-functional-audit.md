# 04. Auditoria Funcional por Fluxos (Functional Audit)

**Documento:** Auditoria de Execução Funcional de Ponta a Ponta  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Ambiente Validado:** Chrome / Edge Headless & Interactive Subagent (`http://localhost:3008/`)  

---

## 1. Metodologia de Validação Funcional

Cada funcionalidade foi submetida ao crivo da regra fundamental da auditoria:
* O botão existe e está visível?
* A ação produz feedback imediato?
* O processamento ocorre com dados reais ou mock transparente?
* O resultado é exibido no viewport sem cortes?
* Os erros e cancelamentos são tratados graciosamente?
* O fluxo persiste ou fecha conforme esperado pelo usuário?

---

## 2. Diagnóstico dos Fluxos Críticos

### Fluxo 1: Primeiro Acesso, Navegação e Onboarding
* **Passos:** Acessar raiz (`/`), rolar pelo Hero, clicar no CTA "Colocar em Movimento" na barra superior ou no rodapé.
* **Comportamento Observado:**
  * O modal de onboarding abre com transição fluida, exibindo 3 etapas de explicação.
  * O clique nos botões de navegação fecha o modal e rola a tela suavemente para `#simulator`.
* **Classificação:** ✅ **Funciona e está bem apresentado.**

---

### Fluxo 2: Seleção e Download em Lote (Bulk ZIP)
* **Passos:** Acessar `#simulator`, clicar em "Selecionar Todas" no Dock, verificar contadores, clicar em "Baixar ZIP".
* **Comportamento Observado:**
  * O botão "Selecionar Todas" atualizou o contador para o número de mídias filtradas (ex: 12 mídias).
  * O botão de download em lote entra em estado de carregamento com texto "Compactando...", empacota via `JSZip` e dispara o download nativo do arquivo `.zip`.
  * **Falha Observada:** Em conexões externas onde imagens sofrem bloqueio de CORS (como links diretos do Unsplash ou Instagram), o JSZip emite avisos no console e gera arquivos vazios de 0 bytes para as imagens bloqueadas, sem exibir um toast de aviso ao usuário ("X imagens não puderam ser baixadas por restrição de CORS da CDN").
* **Classificação:** ⚠️ **Funcional com restrição (Falta feedback de erro pontual).**
* **Severidade:** **P2 (Alto)**.
* **Correção Recomendada:** Utilizar a rota `/api/proxy-media` como fallback automático sempre que o `fetch` direto do blob falhar por CORS.

---

### Fluxo 3: Mineração de Feeds e Comentários Ocultos (Deep Miner)
* **Passos:** No cenário "Pulse Social", rolar a tela, clicar em "Ver 24 respostas ocultas (Deep Miner)".
* **Comportamento Observado:**
  * A lista de comentários aninhados expande suavemente no DOM do post simulado.
  * Mídias anexas (GIFs e fotos de comentários) são renderizadas.
  * **Falha Observada:** O Dock flutuante do extrator **não re-escaneia automaticamente** as novas mídias surgidas no DOM após a expansão dos comentários, a menos que o usuário abra o menu e clique manualmente em "Escanear Página Agora".
* **Classificação:** ⚠️ **Funciona, mas a interface não demonstra isso (Falta sincronismo reativo).**
* **Severidade:** **P2 (Alto)**.
* **Correção Recomendada:** Injetar um `MutationObserver` ou disparar `scanSimulatedPage()` logo após a expansão dos comentários no simulador.

---

### Fluxo 4: Recorte de Tela (Nexus Lens) e Laudo de Custódia (Dossiê)
* **Passos:** Pressionar `Alt + S` ou clicar no botão de recorte em um card de mídia, desenhar retângulo de seleção, visualizar abertura do modal de Dossiê.
* **Comportamento Observado:**
  * O overlay escuro com retículo de mira aparece imediatamente (`NexusLensOverlay.tsx`).
  * O usuário arrasta o cursor e o canvas gera o recorte em base64.
  * O modal [`NexusUnifiedDossierModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusUnifiedDossierModal.tsx) abre com o recorte, hash SHA-256 e dados canônicos da Wikipedia.
  * **Falha Crítica 1 (Armadilha de Foco / Escape):** Ao tentar fechar o Dossiê pelo teclado pressionando `Escape`, o modal **não fechou** (o subagente de navegação precisou clicar manualmente com o mouse no botão "Fechar" do rodapé).
  * **Falha Crítica 2 (Mistura de Contexto):** No laudo forense pericial, existe uma aba com frases estoicas de Sêneca e Epicteto totalmente desconectadas da imagem periciada.
* **Classificação:** ⚠️ **Funcionalidade central funciona, mas com falha grave de acessibilidade/fechamento e ruído de produto.**
* **Severidade:** **P1 (Crítico - Risco de travamento de fluxo do usuário).**

---

### Fluxo 5: Inspeção Pericial em Alta Definição (Lightbox 20x)
* **Passos:** Clicar em qualquer miniatura na grade do Dock ou no botão de lupa de um card.
* **Comportamento Observado:**
  * O visualizador Lightbox abre em tela cheia com fundo preto translúcido e animação suave.
  * A lupa óptica amplia até 20x sem quebrar a proporção.
  * Os filtros ópticos (inversão, negativo, monocromático) funcionam em tempo real via CSS filters.
  * **Falha Observada:** A barra inferior do Lightbox contém botões como "Estúdio de Arte", "Ferramentas Dev" e "Converter Formato" que montam instâncias duplicadas dos modais legados com `z-[1000000]`, sobrepondo o próprio Lightbox.
* **Classificação:** ⚠️ **Funciona, mas com erro arquitetural de modais sobrepostos.**
* **Severidade:** **P2 (Alto)**.
* **Correção Recomendada:** Integrar as ações contextuais diretamente ao `UnifiedInspectorSheet`, eliminando os modais secundários.

---

### Fluxo 6: Ferramental Especialista (Dev, Artista, OSINT)
* **Passos:** No Dock, alternar a aba de workspace entre "Usuário", "Artista", "Dev" e "Busca".
* **Comportamento Observado:**
  * **Dev (SVGO & Tailwind v4):** Funciona perfeitamente. Sanitiza o SVG, remove tags do Illustrator e converte propriedades CSS reais para classes Tailwind utilitárias.
  * **Artista (Paleta & Prompt):** A extração cromática de 5 cores funciona com descarte de alfa real. A engenharia reversa de prompts entrega um modelo estruturado com presets para Midjourney v6 e Flux.1.
  * **Busca & OSINT:** Cálculo real de SHA-256 e geração de links de arquivamento no Wayback Machine.
* **Classificação:** ✅ **Funcional e de alto valor técnico.**

---

### Fluxo 7: Gestão do Dock Flutuante (Arraste e Redimensionamento)
* **Passos:** Clicar no cabeçalho do Dock e arrastar; posicionar o cursor no canto inferior direito (`se`) e puxar para redimensionar.
* **Comportamento Observado:**
  * O arraste funciona, mas sofre de pequenos solavancos se o mouse for movido com velocidade extrema sobre elementos de vídeo (`iframe` ou `<video>`).
  * O redimensionamento responde bem, mantendo os limites de segurança mínimos (320x400).
* **Classificação:** ✅ **Confirmado funcionando.**

---

## 3. Síntese da Auditoria Funcional

```
┌────────────────────────────────────────────────────────────────────────┐
│                        QUADRO DE MATURIDADE REAL                       │
├───────────────────────────────┬────────────────────────────────────────┤
│ Situação                      │ Percentual dos Recursos Auditados      │
├───────────────────────────────┼────────────────────────────────────────┤
│ 1. Funciona e bem apresentado │ 61% (27 funcionalidades)               │
│ 2. Funciona, mas mal cominic. │ 16% (7 funcionalidades)                │
│ 3. Simulado / Mock mascarado  │ 5% (2 funcionalidades - WebGPU / Vec)  │
│ 4. Código morto / Órfão       │ 18% (8 arquivos não utilizados)        │
└───────────────────────────────┴────────────────────────────────────────┘
```
