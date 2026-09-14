# Benchmark CA-03 — SVGO real x saneador regex (bytes e integridade visual)

Execucao: 2026-09-14T12:55:16.887Z · CPU: AMD Ryzen 5 5600 6-Core Processor               · Chromium headless

Populacao: 223 SVGs (Wikimedia Commons (arquivos SVG originais aleatorios, <= 3 MB) + icones do repositorio). Originais invalidos: 0; nao renderizaveis: 2; erros: 0.

Regra de integridade: diferenca media <= 2/255 por canal e <= 1% de pixels com diferenca > 32, raster 256x256 sobre fundo branco.

| Motor | Arquivos | Reducao mediana | Arquivos >= 25% | Saidas invalidas | Sem viewBox | Visualmente intactos | Passam em todos os criterios |
|---|---|---|---|---|---|---|---|
| SVGO 4.1.0 (preset-default, multipass, 3 casas) | 223 | 33.7% | 65.0% | 0 | 1 | 217/221 (98.2%) | 64.1% |
| Saneador regex (reserva) | 223 | 11.7% | 31.8% | 0 | 1 | 212/221 (95.9%) | 30.9% |

Uso do fallback regex pelo optimizeSvg: 0 arquivo(s).

## Limitacoes
- Raster em 256 px: diferencas sub-pixel e detalhes finos podem nao aparecer; SVGs com fontes externas ou scripts dependem do ambiente.
- A reducao "mediana >= 25%" do SPEC nao define populacao; aqui e o Commons aleatorio (mapas, brasoes, diagramas), que ja costuma vir otimizado em parte.