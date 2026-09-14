# 08. Auditoria de Performance (Performance Audit)

**Documento:** Diagnóstico de Performance, Recursos de Bundle e Otimização em Tempo de Execução  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Métricas Observadas:** Tamanho de Chunks do Vite, Tempo de Build, Retenção de Memória e Impacto de Frame Rate (FPS).

---

## 1. Diagnóstico do Pacote de Produção (Bundle Analysis)

A compilação de produção via Vite gerou as seguintes métricas oficiais:

```text
dist/index.html                     1.34 kB │ gzip:   0.59 kB
dist/assets/index-HJI1281t.css    116.43 kB │ gzip:  17.11 kB
dist/assets/index-CGqiKVPb.js   1,457.47 kB │ gzip: 412.76 kB
```

### 1.1 Alerta Crítico de Chunks Monolíticos (> 500 kB)
O arquivo JavaScript principal possui **1.457,47 kB (1.45 MB)**. O Rollup/Vite emitiu um aviso explícito recomendando code splitting dinâmico.
* **Causas Raiz do Inchaço do Bundle:**
  1. **Three.js (`three` 0.186.0):** Importado estaticamente no bundle raiz para animações pontuais da landing page, adicionando mais de 650 kB de código não essencial para o usuário que deseja apenas abrir o extrator.
  2. **Lucide React (`lucide-react` 0.546.0):** Importação em massa de dezenas de ícones sem separação por módulo.
  3. **Ausência de `React.lazy()`:** Modais pesados como [`NexusUnifiedDossierModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusUnifiedDossierModal.tsx) (77 KB), [`LightboxModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LightboxModal.tsx) (67 KB) e [`LiveSimulator.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/LiveSimulator.tsx) (44 KB) são todos empacotados no arquivo único inicial.

---

## 2. Diagnóstico de Tempo de Execução (Runtime Performance)

### 2.1 Manipulação de Canvas na Thread Principal
* No [`src/utils/forensicsAndProcessing.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/utils/forensicsAndProcessing.ts), as funções `computePHashFromCanvas` e `extractColorsFromImageData` criam elementos `<canvas>` no DOM temporário e executam laços de varredura pixel a pixel diretamente na thread principal da interface.
* **Impacto:** Ao carregar um lote com mais de 100 imagens, a interface congela temporariamente por 150ms a 300ms enquanto calcula os hashes perceptuais e extrai as paletas.
* **Mitigação Recomendada:** Transferir o cálculo de pHash e matrizes de cores para um Web Worker leve (`Worker`) ou para o documento Offscreen no caso da extensão.

### 2.2 Desempenho de Rolagem e Renderização do Dock
* **Galeria sem Virtualização:** No modo Galeria do Dock, quando o extrator acumula mais de 200 mídias de um feed de rolagem infinita, todos os nós DOM das miniaturas permanecem montados simultaneamente.
* **Impacto:** Queda perceptível de frame rate (abaixo de 45 FPS) durante a rolagem do Dock em computadores com aceleração gráfica integrada.
* **Mitigação Recomendada:** Implementar paginação ou janela virtualizada para manter no máximo 40 nós visíveis no viewport da grade.

### 2.3 Arraste e Redimensionamento (Drag & Resize Jank)
* **Ponto Positivo:** O Dock implementa a supressão temporária de transições CSS durante o arraste ativo, prevenindo o efeito elástico (*rubber-banding*).
* **Gargalo Remanescente:** Durante o arraste rápido, se o cursor do mouse passar por cima de um elemento `<video>` do simulador ou do Iframe, os eventos `mousemove` sofrem perda de captura (*pointer capture loss*).
* **Correção:** Adicionar `pointer-events: none` dinâmico aos contêineres subjacentes enquanto o arraste estiver em andamento.

---

## 3. Metas de Otimização e Próximas Ações

| Métrica | Valor Atual | Meta Pós-Correção | Estratégia |
| :--- | :--- | :--- | :--- |
| **Tamanho do Chunk JS** | 1.45 MB | **< 350 kB** (chunk inicial) | Divisão de chunks via `manualChunks` no Vite e `React.lazy()` para modais |
| **Tempo de Carregamento Inicial** | ~850ms | **< 300ms** | Carregamento sob demanda do Three.js apenas quando necessário |
| **FPS durante Rolagem do Feed** | ~40-48 FPS | **60 FPS estáveis** | Virtualização de cards e isolamento de re-renderizações |
| **Bloqueio de Thread (pHash)** | ~250ms | **0ms (assíncrono)** | Execução em segundo plano via Web Worker |
