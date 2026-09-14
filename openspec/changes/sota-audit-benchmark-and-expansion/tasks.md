# Tasks — SOTA Audit, Benchmarking and Strategic Expansion

## 1. Auditoria Crítica e Pesquisa de Estado da Arte (SOTA)

- [x] 1.1 Mapear o confronto formal entre o escopo solicitado e o entregue em todas as 8 especificações canônicas
- [x] 1.2 Realizar pesquisa científica e de mercado (arXiv, conferências CVPR/ACL, fóruns OSINT, InVID/WeVerify, Perplexity, Zotero) avaliando métodos alternativos
- [x] 1.3 Elaborar matriz comparativa de metodologias (Léxico TF-IDF vs Bi-encoders Neurais, URLs de busca reversa vs Perceptual Hashing, Heurística vs NER)

## 2. Dataset e Suíte de Benchmarking em Larga Escala (N ≥ 120)

- [x] 2.1 Criar o dataset estruturado `tests/datasets/sota_stress_dataset.json` contendo 120 cenários divididos em 4 categorias (Acadêmico, Filosófico/Semântico, Mídia Forense Degradada e Estresse Extremo)
- [x] 2.2 Desenvolver o script de benchmark estatístico `scripts/eval-sota-stress-benchmark.ts` com cálculo de latência (p50, p90, p99), acurácia, precisão e recuperação
- [x] 2.3 Executar a bateria de testes completa e registrar o log analítico de telemetria em `tests/datasets/sota_stress_report.json`

## 3. Resiliência e Refinamento de Código sob Condições Adversas

- [x] 3.1 Aprimorar o utilitário de referências acadêmicas com suporte resiliente a campos faltantes (sem data "s.d.", autor institucional)
- [x] 3.2 Otimizar o pré-processamento de TF-IDF e paralelos conceituais para textos acima de 50.000 caracteres com corte inteligente
- [x] 3.3 Validar a tipagem TypeScript (`npx tsc --noEmit`) e a suíte de testes unitários (`npm test`)

## 4. Dossiê Executivo e Validação OpenSpec

- [x] 4.1 Consolidar o Dossiê Completo de Metodologias, Concorrência e Engenharia Reversa
- [x] 4.2 Validar a conformidade de todas as especificações com o comando `npx openspec validate --all`
