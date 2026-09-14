# Benchmark CA-02 — HLS para MP4

Execucao: 2026-09-14T13:08:00.419Z · AMD Ryzen 5 5600 6-Core Processor               · navegador: C:/Program Files/Google/Chrome/Application/chrome.exe

| Stream | Esperado | Metodo | Segmentos | MB | Duracao HLS | Duracao no <video> | Dimensoes | Trilhas | Deslocamento A/V (saida / fonte) | Desfasagem introduzida | Seek | Audio decodificado | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| mux-bbb-ts | mp4 | ts-remux | 6 | 1.7 | 60.00 s | 60.00 s | 320x184 | video+audio | 0 / 0 ms | 0 ms | sim | 60.00 s | OK |
| apple-bipbop-ts | mp4 | ts-remux | 6 | 1.7 | 59.86 s | 60.09 s | 400x300 | video+audio | 95.78 / 95.78 ms | 0 ms | sim | 59.86 s | OK |
| apple-fmp4-audio-separado | SEPARATE_AUDIO | - | - | - | - | - | - | - | - | - | - | - | OK (SEPARATE_AUDIO) |

## Limitacoes
- Poucos segmentos por stream (limite de download); nao mede videos longos inteiros nem consumo de memoria.
- Audio em playlist separada, criptografia (AES/DRM), ao vivo e byte-range sao recusados com erro explicito (nao implementados).
- Sincronia verificada pelos timestamps de decodificacao do MP4; nao ha medicao perceptual.