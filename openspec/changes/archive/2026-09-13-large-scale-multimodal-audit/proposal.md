# Proposta: Auditoria Estatística Multimodal em Larga Escala (Nexus Extractor Pro)

## 1. Motivação e Contexto
A validação anterior do pipeline de inteligência reversa, extração de mídias e geração de dossiês foi restrita a uma amostragem reduzida (N=10 cenários) com 100% de taxa de acerto. Como destacado na auditoria técnica, amostragens pequenas sem injeção de falhas e ruído real geram uma falsa percepção de confiabilidade.

Para assegurar estabilidade de nível industrial e blindagem contra falhas em produção, esta especificação estabelece:
1. Uma **matriz de avaliação multimodal expandida (N=60 cenários)** distribuída em 12 categorias distintas.
2. Inclusão mandatória de **mídias não-convencionais**: vídeos (MP4/WebM/HLS), animações GIF, vetores SVG, mídias em Canvas e imagens de fundo CSS.
3. Extração e identificação de **texto e tipografia embutida (OCR)** em memes, banners, capturas de tela e recibos.
4. Injeção de **casos de borda adversariais (20% da amostragem)**: URLs inacessíveis (404/500), timeouts controlados, disclaimers de cookies, spam em comentários e formatos corrompidos.
5. Aferição estatística contínua por métricas padronizadas: **Recall, Precisão, F1-Score, estabilidade DISC21 pHash, taxa de rejeição de ruído M-MSR e latências percentílicas (p50, p95, p99)**.

## 2. Escopo da Mudança
- Criação de dataset de ground-truth com 60 cenários anotados (`multimodal_large_scale_dataset.json`).
- Suporte a extração de texto OCR no motor multimodal (`/api/ai-analyze` e `/api/dossier/generate`).
- Resiliência aumentada para URLs de vídeo e GIFs com fallback de pôster e contexto de mídia em movimento.
- Runner de auditoria estatística automatizado (`scripts/eval-comprehensive-audit.ts`).
