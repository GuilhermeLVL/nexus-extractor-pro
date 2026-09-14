# 09. Auditoria de Dados e Integrações (Data & Integration Audit)

**Documento:** Mapeamento de Proveniência de Dados, APIs e Fidelidade de Integração  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Escopo:** APIs do Backend Express, Serviços de IA, Fontes Abertas (OSINT) e Mocks In-Memory.

---

## 1. Classificação das Fontes de Dados

Para evitar que dados simulados sejam confundidos com integração real, cada fluxo de dados foi rastreado até a sua origem de execução:

1. **Dados Reais e Validados (Produção Real):**
   * **Hash SHA-256:** Calculado via `crypto.subtle.digest('SHA-256')` com fallback matemático. Entrega a assinatura criptográfica exata da string ou blob fornecido.
   * **Sanitizador SVGO:** Parser regex e normalizador de XML real no frontend.
   * **Conversor CSS -> Tailwind v4:** Mapeador algorítmico real baseado no objeto de estilos computados.
   * **Pesquisa de Entidade Wikipedia:** Chamada HTTP real via `fetch` para `pt.wikipedia.org` e `en.wikipedia.org/api/rest_v1/page/summary/`.
   * **Empacotador ZIP:** Geração real de arquivo binário `.zip` pelo `JSZip` com download no cliente.
   * **Extração de Cores Dominantes:** Leitura real de matriz RGBA do Canvas com descarte de pixels transparentes.

2. **Dados Híbridos / Resilientes (Real com Fallback Local):**
   * **Análise Multimodal de Mídia (`/api/ai-analyze`):** Conecta-se à API oficial do Google Gemini quando `GEMINI_API_KEY` for fornecida. Caso contrário, gera uma análise estruturada por heurísticas sem quebrar a interface.
   * **Laudo de Dossiê OSINT (`/api/dossier/generate`):** Combina dados reais da Wikipedia com extração de metadados da imagem e notas periciais contextuais.

3. **Mocks e Simulações que se Apresentam como Recursos Reais (Ilusões de Engenharia):**
   * **Endpoint `/api/dossier/vectorize` ([`server.ts:1091`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/server.ts#L1091)): Retorna falso vetor DCT e paleta fixa `["#1e293b", "#0ea5e9", "#f8fafc", "#64748b"]`.
   * **Motor WebGPU ([`src/services/webGpuEngine.ts:73`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/services/webGpuEngine.ts#L73)):** Retorna texto pré-gravado com atraso simulado de 800ms.
   * **Cenários do Simulador ([`src/data/simulatedSites.ts`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/data/simulatedSites.ts)):** Conjuntos de posts em JSON estático com imagens do Unsplash e vídeos MDN.

---

## 2. Tabela de Confiança de Dados e Integração

| Funcionalidade | Fonte dos Dados | É Real ou Mock? | Integração Validada? | Persistência | Nível de Confiança |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Hash SHA-256 Forense** | `SubtleCrypto` nativo | **100% Real** | ✅ Sim | Não (efêmero) | **Máximo (100%)** |
| **Download em Lote ZIP** | `JSZip` / Memória local | **100% Real** | ✅ Sim | Disco local (.zip) | **Máximo (100%)** |
| **Otimizador SVGO** | Parser Regex / DOM | **100% Real** | ✅ Sim | Clipboard | **Máximo (100%)** |
| **CSS para Tailwind v4** | Computed Style Map | **100% Real** | ✅ Sim | Clipboard | **Máximo (100%)** |
| **Extração de Paleta Cromática** | Canvas 2D Pixel Buffer | **100% Real** | ✅ Sim | Clipboard | **Máximo (100%)** |
| **Entidade Canônica OSINT** | Wikipedia REST API | **100% Real** | ✅ Sim | Não (API ao vivo) | **Alto (95%)** |
| **Análise de Visão Multimodal** | Gemini 2.0 / Heurística | **Híbrido** | ✅ Sim (Fallback) | Não (em memória) | **Moderado (75%)** |
| **Vetorização pHash Server** | `server.ts` charCode | ❌ **Mock Mascarado** | ⚠️ Falha conceitual | N/A | **Nulo (0%)** |
| **Transcrição de Áudio WebGPU**| `setTimeout(800)` | ❌ **Mock Mascarado** | ⚠️ Sem chamada real | N/A | **Nulo (0%)** |
| **Mídia dos Cenários Web** | `simulatedSites.ts` | **Mock Declarado** | ✅ Sim | Estático | **Alto para Demo** |

---

## 3. Diretrizes para Retificação

1. **Remoção de Alegações Falsas:**
   * O endpoint `/api/dossier/vectorize` deve passar a calcular o hash perceptual real da imagem transmitida via buffer, ou ser explicitamente documentado como demonstrador de esquema.
   * O `webGpuEngine.ts` deve verificar a presença real de `navigator.gpu` e, caso não haja modelo carregado localmente, informar honestamente: *"Transcrição WebGPU em fase experimental / Fallback em nuvem ativo"*, eliminando o delay simulado.
2. **Transparência Visual de Dados:**
   * No cabeçalho do Simulador, incluir uma etiqueta visível: *"Ambiente de Demonstração Interativa com Mídias Controladas"*.
