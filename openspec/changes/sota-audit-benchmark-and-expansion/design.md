## Context

O Nexus Extractor Pro consolidou a arquitetura unificada de Dossiê Forense e Descoberta Semântica de Citações. Para validar se as escolhas tecnológicas atendem ao estado da arte (SOTA) em performance, resiliência e precisão em cenários de estresse, implementa-se um framework de auditoria crítica, bateria de testes em escala (N ≥ 120) e especificações para a evolução arquitetural.

## Goals / Non-Goals

**Goals:**
- Projetar e executar uma suíte de estresse estatístico com no mínimo 120 cenários cobrindo casos adversariais (imagens sem EXIF, textos com ruído, formatos truncados, citações sem data, citações com múltiplos autores).
- Analisar metodologicamente os algoritmos atuais (TF-IDF vs bi-encoders neurais; URLs de busca reversa vs perceptual hashing pHash/dHash; heurística léxica vs NER ontológico).
- Mapear os produtos concorrentes líderes (InVID/WeVerify, OSINT Combine, Perplexity, Zotero, Obsidian) e estabelecer matriz comparativa de funcionalidades e defasagens.
- Gerar dossiê executivo fundamentado em artigos científicos (arXiv, CVPR, ACL) e pesquisas recentes sobre extração multimodal de conhecimento.

**Non-Goals:**
- Substituir o motor leve atual por modelos LLM pesados de 7B no cliente que inviabilizariam o funcionamento rápido da extensão no Chrome.
- Depender obrigatoriamente de APIs pagas para as funcionalidades centrais offline da extensão.

## Decisions

### 1. Suíte de Avaliação Automatizada com Amostragem Estatística (N=120)
- **Decisão**: Desenvolver o script `scripts/eval-sota-stress-benchmark.ts` e o dataset correspondente `tests/datasets/sota_stress_dataset.json` com 120 casos de teste distribuídos em 4 quadrantes:
  1. *Citações Canônicas & Acadêmicas*: ABNT, APA, Chicago, BibTeX sob diferentes complexidades.
  2. *Paralelos Filosóficos & Semânticos*: Teste de recuperação de conceitos correlatos e proximidade de cosseno.
  3. *Mídia Forense Degradada*: Amostras sem EXIF, com compressão JPEG extrema e cortes.
  4. *Cenários de Estresse & Edge Cases*: Textos acima de 50.000 caracteres, caracteres especiais, URLs malformadas.
- **Alternativas consideradas**: Testes manuais no navegador (descartados por falta de repetibilidade e incapacidade de medir percentis p50/p95/p99 com precisão).

### 2. Trade-Off Metodológico: Léxico (TF-IDF) vs Neural (Bi-Encoder / ONNX)
- **Decisão**: Manter o algoritmo TF-IDF com n-grams para resposta imediata (< 2ms) na UI do Dock e planejar arquitetura assíncrona desacoplada via Web Worker para modelos neurais (ex: `all-MiniLM-L6-v2` via Transformers.js) para cálculo semântico denso quando acionado pelo usuário.
- **Justificativa**: Executar modelos de 25MB a 80MB no thread de renderização da extensão Chrome degrada a taxa de quadros (FPS) para < 15 FPS durante a digitação no feed.

### 3. Hashing Perceptual Local vs Motores de Busca Externa
- **Decisão**: A combinação de URLs de motores consolidados (Lens, TinEye, Bing, Yandex) oferece alcance global insuperável na web indexada, mas deve ser complementada por Hashing Perceptual (DCT / dHash) no cliente para deduplicação local instantânea de quadros idênticos em vídeos e feeds.

## Risks / Trade-offs

- **[Carga de CPU no Navegador]** → Mitigado limitando o pré-processamento de N-Grams e normalização a fatias de até 50.000 caracteres com tokenização lazy.
- **[Atrasos de Rede na Wikidata]** → Mitigado por cache em memória com TTL longo e fallback léxico offline imediato.
- **[Qualidade de Dados Adversariais]** → O benchmark deve incluir intencionalmente entradas corrompidas para medir a taxa de resiliência e degradação suave.
