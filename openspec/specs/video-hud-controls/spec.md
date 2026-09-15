# video-hud-controls Specification

## Purpose
TBD - created by archiving change video-hud-reliability. Update Purpose after archive.
## Requirements
### Requirement: Captura de quadro na resolução nativa

A captura de quadro SHALL produzir uma imagem com as dimensões nativas do vídeo (`videoWidth` × `videoHeight`). Quando o navegador bloquear a leitura do canvas (vídeo de outra origem sem CORS), o sistema SHALL informar o motivo e SHALL NOT gerar arquivo vazio nem falhar em silêncio.

#### Scenario: Vídeo da mesma origem

- **WHEN** o usuário captura o quadro de um vídeo 640×360 da mesma origem
- **THEN** a imagem gerada SHALL ter 640×360 px

#### Scenario: Canvas bloqueado

- **WHEN** o vídeo é de outra origem sem CORS
- **THEN** o sistema SHALL exibir "Captura bloqueada pelo site (vídeo de outra origem sem CORS)"

### Requirement: Boost de áudio sem silenciar

O boost de áudio SHALL ser aplicado apenas quando o elemento de vídeo puder ser roteado pelo Web Audio sem silenciar (mesma origem da página ou `crossOrigin` com CORS). Nos demais casos, o controle SHALL ficar desabilitado com o motivo.

#### Scenario: Vídeo de outra origem sem CORS

- **WHEN** o vídeo vem de outra origem e não declara `crossOrigin`
- **THEN** o controle de boost SHALL estar desabilitado e SHALL informar que o áudio seria silenciado

### Requirement: Passo de quadro confiável

O passo de ±1 quadro SHALL usar a taxa de quadros medida quando o navegador oferecer `requestVideoFrameCallback`, e 30 fps declarados em caso contrário. O sistema SHALL NOT mover o vídeo para o início quando a duração for desconhecida.

#### Scenario: Duração desconhecida

- **WHEN** `duration` é NaN e o usuário avança 1 quadro
- **THEN** `currentTime` SHALL aumentar em um quadro a partir do tempo atual

### Requirement: Loop A-B e atalhos

O controlador do Lightbox SHALL oferecer marcação dos pontos A e B, limpeza do loop e repetição do trecho enquanto ativo. As teclas ← e → SHALL recuar e avançar 1 quadro com o foco no controlador.

#### Scenario: Trecho em repetição

- **WHEN** A = 2 s e B = 4 s estão marcados e a reprodução passa de 4 s
- **THEN** a reprodução SHALL voltar para 2 s

