# 07. Auditoria de Acessibilidade (Accessibility Audit)

**Documento:** Auditoria de Conformidade WCAG 2.2 (Níveis A e AA)  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Ferramentas e Métodos:** Inspeção de Árvore de Acessibilidade no Navegador, Verificação de Foco de Teclado, Simulação de Leitor de Tela e Análise de Contraste.

---

## 1. Diagnóstico Geral de Acessibilidade

O aplicativo possui uma apresentação visual moderna e legível, mas apresenta **falhas estruturais de acessibilidade motora e para tecnologia assistiva**, decorrentes do uso intensivo de `divs` clicáveis sem semântica nativa e da ausência de armadilha e liberação controlada de foco nos modais.

---

## 2. Principais Não-Conformidades Identificadas

### 2.1 Fechamento por Teclado e Armadilhas de Foco (WCAG 2.1.2 — No Keyboard Trap)
* **Critério Afetado:** WCAG 2.1.2 Nível A (Sem Armadilha de Teclado).
* **Problema:** No [`NexusUnifiedDossierModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusUnifiedDossierModal.tsx) e no [`NexusLensOverlay.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusLensOverlay.tsx), o foco não é aprisionado dentro do diálogo quando ele abre. O usuário navegando com `Tab` continua focando links da página hospedeira por trás do backdrop escuro.
* **Falha de Saída:** O ouvinte de tecla `Escape` não cancela o modal em todos os sub-estados periciais, forçando o uso do mouse.
* **Severidade:** **P1 (Crítico)**.
* **Correção:** Implementar hook `useFocusTrap` que captura o foco no primeiro elemento interativo ao abrir o modal e devolve o foco ao elemento originário ao fechar por `Escape` ou clique.

### 2.2 Alvos de Toque e Espaçamento Motor (WCAG 2.5.8 — Target Size Minimum)
* **Critério Afetado:** WCAG 2.5.8 Nível AA (Alvo Mínimo de 24x24px / recomendado 44x44px em telas de toque).
* **Problema:** Na barra de ferramentas do Dock flutuante e nos cards de miniaturas, botões de ação rápida como "Fechar", "Espiar", "Copiar" e "Ampliar" possuem dimensões físicas de apenas `18x18px` a `22x22px` (`p-1`, `w-3.5 h-3.5`).
* **Impacto:** Usuários com dificuldades motoras ou operando em telas sensíveis ao toque (tablets, laptops touchscreen) enfrentam dificuldade substancial para acionar o botão desejado sem errar o clique.
* **Severidade:** **P2 (Alto)**.
* **Correção:** Expandir o *hit-box* transparente dos botões através de `min-w-[36px] min-h-[36px]` ou `p-2`.

### 2.3 Botões Apenas com Ícones sem `aria-label` (WCAG 4.1.2 — Name, Role, Value)
* **Critério Afetado:** WCAG 4.1.2 Nível A.
* **Problema:** Diversos botões no [`NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx) renderizam exclusivamente componentes `<Icon />` da biblioteca `lucide-react` sem nenhum texto interno e sem o atributo `aria-label`.
* **Impacto:** Leitores de tela (NVDA, JAWS, VoiceOver) anunciam apenas *"botão"* sem indicar a finalidade da ação.
* **Severidade:** **P2 (Alto)**.
* **Exemplo de Correção:**
  ```tsx
  // Antes:
  <button onClick={selectAll} className="p-1 text-zinc-400">
    <CheckSquare className="w-4 h-4" />
  </button>

  // Depois:
  <button 
    onClick={selectAll} 
    aria-label="Selecionar todas as mídias da galeria"
    className="p-2 min-w-[36px] min-h-[36px] text-zinc-400 focus-visible:ring-2 focus-visible:ring-white"
  >
    <CheckSquare className="w-4 h-4" aria-hidden="true" />
  </button>
  ```

### 2.4 Anúncio de Ações Assíncronas (WCAG 4.1.3 — Status Messages)
* **Critério Afetado:** WCAG 4.1.3 Nível AA.
* **Problema:** Quando o empacotamento ZIP é concluído ou a deduplicação pHash é finalizada, a mensagem surge apenas visualmente na tela através de um badge. Usuários com deficiência visual não são notificados da conclusão do processamento.
* **Severidade:** **P3 (Médio)**.
* **Correção:** Adicionar uma região viva oculta (`aria-live="polite"` e `role="status"`) que receba as notificações emitidas pela aplicação.

### 2.5 Respeito à Preferência de Redução de Movimento (WCAG 2.3.3 — Animation from Interactions)
* **Critério Afetado:** WCAG 2.3.3 Nível AAA.
* **Problema:** As transições do Hero e as animações de abertura dos modais e do Dock utilizam a biblioteca Motion sem verificar a diretiva CSS `@media (prefers-reduced-motion: reduce)`.
* **Severidade:** **P3 (Médio)**.
* **Correção:** Aplicar `motion-reduce:transition-none` e desativar animações expansivas para usuários que declararam sensibilidade a movimento vestibular no sistema operacional.
