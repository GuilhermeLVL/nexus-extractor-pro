# Benchmark CA-05 — pHash DCT em imagens reais

Execucao: 2026-09-14T13:21:31.560Z · CPU: AMD Ryzen 5 5600 6-Core Processor               · Node v24.18.0 · Chromium headless

## Populacao
- Fonte: Wikimedia Commons, generator=random, namespace File, JPEG/PNG >= 256 px, miniatura 512 px
- Imagens com hash: 872 (falhas de download: 128; de decodificacao: 0)
- Pares positivos (5 transformacoes que o pHash deve tolerar): 4360
- Pares negativos (imagens diferentes): 4360

## Resultado no limiar Hamming <= 5
- Precisao balanceada: **100.00%** (meta SPEC >= 98%: ATINGIDA)
- Precisao bruta nesta amostra: 100.00% · Taxa de falso positivo: 0.00% (0 pares)
- Recall nas transformacoes toleradas: 78.14%

| Transformacao | Recall | Hamming mediana | Hamming p95 |
|---|---|---|---|
| resize50 | 99.89% | 0 | 2 |
| jpeg40 | 99.66% | 0 | 2 |
| brightness120 | 92.43% | 2 | 6 |
| crop5 | 5.05% | 12 | 20 |
| watermark | 93.69% | 2 | 6 |
| flipH | 0.00% | 32 | - |
| rotate90 | 0.00% | 30 | - |

flipH e rotate90 nao sao invariancias do pHash DCT; aparecem apenas para documentar o limite.

## Varredura de limiar
| Limiar | Recall | FPR | Precisao balanceada |
|---|---|---|---|
| 0 | 47.82% | 0.00% | 100.00% |
| 2 | 71.12% | 0.00% | 100.00% |
| 4 | 78.14% | 0.00% | 100.00% |
| 5 | 78.14% | 0.00% | 100.00% |
| 6 | 81.77% | 0.00% | 100.00% |
| 8 | 85.57% | 0.00% | 100.00% |
| 10 | 89.40% | 0.00% | 100.00% |
| 12 | 93.03% | 0.00% | 100.00% |

## Limitacoes
- Imagens aleatorias do Commons (fotos, mapas, digitalizacoes); nao representa feeds sociais, memes ou capturas de tela.
- Transformacoes sinteticas geradas no navegador, nao reuploads reais em plataformas.
- Pares negativos amostrados (nao todos contra todos); pares com distancia 0 podem ser duplicatas reais do Commons (listadas em results.json).
- Precisao balanceada assume proporcao 1:1 entre pares iguais e diferentes; em deduplicacao real a proporcao depende do feed.