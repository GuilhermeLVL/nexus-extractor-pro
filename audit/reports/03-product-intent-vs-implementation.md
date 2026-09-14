# 03. Reconstrução da Intenção do Produto vs. Implementação Real

**Documento:** Análise Comparativa de Fidelidade entre Planejamento e Código Entregue  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Fontes de Verdade Comparadas:** [`SPEC.md`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/SPEC.md) (v8.0.0-PROD), [`DOSSIE_INTELIGENCIA_PRODUTO.md`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/DOSSIE_INTELIGENCIA_PRODUTO.md), commits e a base de código ativa.

---

## 1. Visão Geral do Confronto

A análise de engenharia e produto revelou um **abismo substancial entre a especificação arquitetural aprovada (`SPEC.md`) e o código efetivamente mantido em produção**. 

Enquanto a documentação de inteligência de produto e os testes automatizados comunicam uma plataforma concluída com padrões SOTA (*State of the Art*), observabilidade total e arquitetura modular, a implementação real apresenta atalhos técnicos, simulações hardcoded, componentes hiper-monolíticos e um grave desvio temático (enxertia de citações filosóficas em um produto de mineração de mídia).

---

## 2. Comparativo Item a Item (Intenção Planejada vs. Implementação)

### 2.1 Refatoração e Desmonolitização do Dock
* **Intenção Planejada (`SPEC.md` §2.1 & §7.1):**
  > *"Refatoração do componente monolítico (NexusExtractorDock.tsx com 2.400 linhas) em arquitetura modular baseada em Command Palette (⌘K) e Surface Ladder."*
* **Implementação Encontrada:**
  O arquivo [`src/components/NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx) **não foi reduzido: ele expandiu para 2.711 linhas**. O `CommandPaletteModal` foi adicionado como mais um modal filho dentro do próprio Dock, agravando o acoplamento em vez de simplificá-lo.
* **Comportamento Esperado:** Um Dock enxuto (<400 linhas), delegando sub-responsabilidades a componentes atômicos desacoplados (Player, Toolbar, Grid, FilterEngine).
* **Comportamento Observado:** O componente gerencia diretamente redimensionamento por ponteiro, centenas de variáveis de estado, filtros avançados, 3 modos de exibição e 8 modais simultâneos.
* **Risco para o Usuário:** Alta latência de renderização em lotes grandes e alto risco de quebra de interface a cada ajuste pontual.

---

### 2.2 Eliminação de Duplicidades e Consolidação de Modais
* **Intenção Planejada (`SPEC.md` §7.1):**
  > *"A aplicação possuía 6 modais distintos declarados repetidamente no LiveSimulator.tsx, LightboxModal.tsx e NexusExtractorDock.tsx. Novo padrão: Unified Inspector Sheet (painel lateral retrátil único que se adapta dinamicamente ao perfil ativo), eliminando múltiplos overlays e modais z-index conflitantes."*
* **Implementação Encontrada:**
  O componente [`UnifiedInspectorSheet.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/UnifiedInspectorSheet.tsx) foi criado e incluído no Dock, **mas os 6 modais legados NÃO foram removidos**. Eles continuam montados e ativos simultaneamente em:
  * [`LiveSimulator.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LiveSimulator.tsx) (linhas 981, 990, 998): monta `ArtStudioModal`, `AiAnalysisModal`, `NexusUnifiedDossierModal`.
  * [`LightboxModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LightboxModal.tsx) (linhas 1237, 1245, 1253, 1262): monta `ArtConverterModal`, `DevToolsPanel`, `NexusUnifiedDossierModal`, `AssetTreatmentsModal`.
  * [`NexusExtractorDock.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusExtractorDock.tsx) (linhas 2598, 2609, 2618, 2627, 2637, 2645): monta todos os anteriores em paralelo com o `UnifiedInspectorSheet`!
* **Comportamento Esperado:** O usuário clica em inspecionar e vê uma gaveta lateral fluida, sem nenhum modal flutuante cobrindo a tela.
* **Comportamento Observado:** Dependendo de onde o usuário clica (no card do simulador, na miniatura do dock ou na barra de ações do lightbox), diferentes instâncias de modais competem por z-index (`z-[60]` até `z-[1000002]`).
* **Risco para o Usuário:** Travamento de ponteiro, overlays escuros acumulados tornando a tela ilegível e quebra do atalho `Escape`.

---

### 2.3 Vetorização pHash de 64-bits (Meta DISC21)
* **Intenção Planejada (`SPEC.md` §3.1 & §5 CA-05):**
  > *"Vetor de 64 bits baseado em DCT conforme benchmark DISC21 (Meta AI). Deduplicação inteligente de imagens por pHash com distância Hamming ≤ 5."*
* **Implementação Encontrada no Backend ([`server.ts:1091-1118`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/server.ts#L1091-L1118)):**
  ```typescript
  let hash = "";
  for (let i = 0; i < 16; i++) {
    const charCode = (imageUrl.charCodeAt(i % imageUrl.length) * 31 + i * 17) % 16;
    hash += charCode.toString(16);
  }
  ```
* **Diferença Crítica:** O endpoint `/api/dossier/vectorize` calcula um pseudo-hash baseado nos **caracteres da URL** e devolve uma paleta de cores estática (`["#1e293b", "#0ea5e9", "#f8fafc", "#64748b"]`). Ele não abre a imagem, não converte pixels para matriz DCT e não calcula frequência espacial.
* **Evidência no Frontend ([`forensicsAndProcessing.ts:34-70`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/utils/forensicsAndProcessing.ts#L34-L70)):** O frontend possui uma implementação real via Canvas 2D (`computePHashFromCanvas`), mas a rota de API correspondente que deveria validar o vetor server-side entrega uma simulação.
* **Risco para o Usuário:** Se duas fotos diferentes tiverem o mesmo nome de URL, o sistema dirá que são duplicadas; se a mesma imagem estiver hospedada em URLs com query strings distintas, o backend falhará em reconhecer a equivalência.

---

### 2.4 Transcrição WebGPU Local-First (Whisper In-Browser)
* **Intenção Planejada (`SPEC.md` §4.2 RNF-06):**
  > *"Para transcrição de áudio e embeddings visuais: priorizar execução local no hardware do usuário via Transformers.js v3 (device: 'webgpu'). Fallback automático para Gemini 2.0 Flash."*
* **Implementação Encontrada ([`src/services/webGpuEngine.ts:73-80`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/services/webGpuEngine.ts#L73-L80)):**
  ```typescript
  // Simulação otimizada de inferência local com pipeline WebGPU
  await new Promise(resolve => setTimeout(resolve, 800));
  return {
    text: 'Áudio transcrito localmente via acelerador neural WebGPU in-browser.',
    engine: 'webgpu',
    confidence: 0.96
  };
  ```
* **Comportamento Esperado:** Download de modelo compacto Whisper quantized (ONNX) e transcrição dos chunks de áudio via WebGPU real.
* **Comportamento Observado:** Um atraso artificial de 800 milissegundos seguido de texto estático mockado.
* **Risco para o Usuário:** Propaganda enganosa de recurso inexistente, gerando frustração imediata quando o usuário tenta transcrever um áudio em outro idioma ou contexto.

---

### 2.5 Desvio Temático: Módulo de Citações Filosóficas (Seneca / Nietzsche)
* **Intenção Planejada no Produto Original:** Extrator industrial de mídias web para Artistas, Desenvolvedores, Investigadores e Criadores.
* **Implementação Encontrada no Repositório:**
  * [`src/services/wikidataService.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/services/wikidataService.ts): 162 linhas mapeando biografias de Sêneca, Marco Aurélio, Epicteto, Nietzsche, Sartre e Camus.
  * [`src/services/quoteKnowledgeService.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/services/quoteKnowledgeService.ts): 262 linhas de banco de dados offline de frases com WikiLinks.
  * [`src/utils/semanticSimilarity.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/utils/semanticSimilarity.ts): Motor de similaridade TF-IDF e gerador de normas ABNT NBR 6023, APA e BibTeX.
  * [`src/components/KnowledgeQuotesModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/KnowledgeQuotesModal.tsx): Modal de 30 KB dedicado a citações acadêmicas.
  * [`scripts/run-unit-tests.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/scripts/run-unit-tests.ts): Testes 9 e 10 focados exclusivamente em validar Sêneca e normas ABNT.
* **Origem da Anomalia:** Identificada na pasta [`openspec/changes/archive/2026-09-13-semantic-knowledge-quote-harvester`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/openspec/changes/archive/2026-09-13-semantic-knowledge-quote-harvester). Uma especificação experimental anterior foi incorporada sem filtro, sequestrando a identidade do extrator.
* **Risco para o Usuário:** Confusão de posicionamento de produto. O usuário abre um extrator de fotos e vídeos e encontra ferramentas para formatar teses acadêmicas de filosofia estoica.

---

## 3. Síntese do Diagnóstico de Fidelidade

```
                                  [ESPECIFICAÇÃO MESTRA]
                                             │
                        ┌────────────────────┴────────────────────┐
                        ▼                                         ▼
              [RECURSOS CONCLUÍDOS]                     [LACUNAS E DESVIOS]
                        │                                         │
              • SHA-256 Forense real                    • Monólito NexusExtractorDock (2711L)
              • Sanitizador SVGO real                   • 6 Modais duplicados concorrentes
              • Tradutor Tailwind v4 real               • Vectorize API com mock de charCode
              • Extração Cromática real                 • WebGPU com setTimeout(800) falso
              • Lightbox com Lupa 20x real              • Desvio de escopo (Citações Sêneca)
              • Recorte Nexus Lens real                 • 8 Componentes órfãos em src/components
```
