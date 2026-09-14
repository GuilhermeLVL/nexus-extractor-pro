# Design: Modelo Probabilístico & Arquitetura da Auditoria Multimodal

## 1. Arquitetura do Dataset Multimodal (N=60)
O dataset é estratificado em 12 classes representativas do ecossistema web moderno:
1. `photos_fhd_4k` (6 casos): Fotos de alta resolução (1920x1080 a 3840x2160) com metadados EXIF e paletas variadas.
2. `web_videos` (5 casos): Fontes de vídeo MP4, WebM e HLS com verificação de playback e extração de metadados.
3. `animated_gifs` (5 casos): Animações GIF (Giphy / Tenor) com múltiplos frames e categorização dinâmica.
4. `vector_svg` (5 casos): SVGs com declarações XML, tags de software (Illustrator/Figma) e entidades que exigem sanitização SVGO.
5. `text_dense_ocr` (6 casos): Mídias com texto legível (memes, infográficos, recibos e telas de software) para OCR multimodal.
6. `canvas_and_css_bg` (5 casos): Elementos com `background-image: url(...)` e pixels gerados dinamicamente via canvas 2D.
7. `icons_and_favicons` (5 casos): Micro-ativos (16x16 até 512x512) com transparência e geração de pacotes PWA.
8. `ecommerce_products` (5 casos): Imagens de produtos para remoção de fundo e extração cromática limpa.
9. `adversarial_network` (6 casos): URLs 404, 500, timeouts simulados de 7s e domínios inexistentes (teste de degradação graciosa).
10. `adversarial_noise_mmsr` (4 casos): Páginas com comentários sujos (cookies, newsletters, bot phrases) testando a taxa de rejeição.
11. `phash_perturbation_disc21` (4 casos): Imagens com distorção geométrica leve, corte e ruído medindo estabilidade de distância de Hamming.
12. `real_world_dossier` (4 casos): Dossiês completos combinando fontes Reddit, Wikipedia e portais de notícias.

## 2. Métricas e Fórmulas de Avaliação
- **Recall de Extração**: $R = \frac{TP}{TP + FN}$ (proporção de mídias válidas detectadas com sucesso).
- **Precisão de Categorização**: $P = \frac{TP}{TP + FP}$ (acerto na classificação de formato/categoria).
- **Taxa de Rejeição de Ruído (M-MSR)**: $N_r = \frac{\text{Ruídos Descartados}}{\text{Total de Ruídos Injetados}} \ge 92\%$.
- **Estabilidade DISC21 pHash**: $\Delta H \le 6$ sob compressão e corte leve de imagem.
- **Distribuição de Latência**: Registro contínuo de tempos em milissegundos para apuração de $p_{50}$, $p_{95}$ e $p_{99}$.
