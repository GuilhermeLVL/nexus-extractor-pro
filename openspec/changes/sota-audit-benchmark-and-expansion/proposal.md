## Why

O ecossistema do Nexus Extractor Pro atingiu a maturidade funcional nas suas 8 especificações originais. No entanto, para elevar a plataforma a um patamar de liderança contra ferramentas forenses e acadêmicas de mercado (como InVID/WeVerify, Perplexity, Zotero e OSINT Combine), é indispensável uma auditoria metodológica profunda de ponta a ponta. Esta mudança confronta o escopo solicitado com a entrega real, submete a aplicação a testes de estresse em larga escala (N ≥ 120) com dados adversariais e ruído, investiga o estado da arte científico e de mercado, e define uma arquitetura de nova geração orientada a alta performance e precisão ontológica.

## What Changes

- **Auditoria Metodológica Crítica**: Análise formal de o que foi solicitado vs entregue em cada especificação, avaliando trade-offs entre abordagens heurísticas locais (TF-IDF, regex, SPARQL direto) e modelos neurais/vetoriais de última geração (WebGPU, ONNX Runtime, Embeddings SOTA).
- **Benchmarking em Larga Escala (N ≥ 120)**: Implementação de suíte de testes de estresse automatizada com amostragem estatística de alta densidade cobrindo cenários acadêmicos, jornalísticos, redes sociais, imagens com compressão severa e textos corrompidos.
- **Dossiê SOTA e Concorrência**: Análise comparativa aprofundada com referências acadêmicas (CVPR, ACL, arXiv) e concorrentes diretos de OSINT e curadoria científica.
- **Roadmap de Inovação e Otimização**: Especificação de melhorias arquiteturais tangíveis (hashing perceptual pHash, Web Workers para inferência assíncrona, integração de grafos de conhecimento locais e padrões de credenciais de conteúdo C2PA).

## Capabilities

### New Capabilities
- `sota-benchmarking-and-stress-suite`: Suíte de avaliação estatística profunda e testes de estresse em larga escala (N ≥ 120 cenários) medindo precisão, revocação (recall), latência (p50/p95/p99) e resiliência a falhas sob condições adversas.
- `forensic-methodology-and-adversarial-audit`: Mecanismos de auditoria forense adversarial para verificação de adulteração de imagem, extração de citações em textos degradados e validação ontológica de autorias contra alucinações.

### Modified Capabilities
- `academic-citation-export`: Expansão dos padrões de exportação para suporte a CSL-JSON (Citation Style Language) e tratamento robusto de metadados incompletos em fontes degradadas.
- `conceptual-parallel-engine`: Especificação de camada híbrida de similaridade combinando TF-IDF com projeções vetoriais densas e normalização de termos ontológicos.

## Impact

- **Código & Scripts**: Criação de scripts de benchmark estatístico avançado (`scripts/eval-sota-stress-benchmark.ts`).
- **Arquitetura**: Documentação de arquitetura SOTA com guias de migração para Web Workers e inferência local via WebGPU.
- **Documentação**: Dossiê técnico completo comparativo de concorrência e metodologias publicado em artefato e repositório.
