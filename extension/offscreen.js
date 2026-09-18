// Nexus Extractor Pro — Offscreen Document: gravacao do audio da aba.
//
// chrome.tabCapture.getMediaStreamId() roda na service worker (background.js), mas o
// MediaStream de verdade (via navigator.mediaDevices.getUserMedia) so pode ser obtido num
// DOCUMENTO (nao numa service worker, que nao tem essa API) — por isso o Offscreen Document.
//
// Sem CORS: chrome.tabCapture captura o audio ja misturado/decodificado que a aba emite para o
// sistema, nao le samples de um <audio>/<video> via canvas/audio-graph sujeito a taint CORS —
// funciona em qualquer aba, independente de cabecalho CORS do stream original (relatorio 02 §4).

let mediaStream = null;
let audioContext = null;
let recorder = null;
let recordedChunks = [];

async function startCapture(streamId) {
  if (recorder) {
    throw new Error('Já existe uma gravação em andamento.');
  }
  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId,
      },
    },
    video: false,
  });

  // tabCapture e exclusivo: sem reconectar ao destino, o usuario perde o audio da aba enquanto
  // grava. AudioContext + destination mantem a reproducao normal ao vivo.
  audioContext = new AudioContext();
  const source = audioContext.createMediaStreamSource(mediaStream);
  source.connect(audioContext.destination);

  recordedChunks = [];
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
  recorder = new MediaRecorder(mediaStream, { mimeType });
  recorder.addEventListener('dataavailable', (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  });
  recorder.start();
}

async function stopCapture() {
  if (!recorder) {
    throw new Error('Nenhuma gravação em andamento.');
  }
  const finished = new Promise((resolve) => {
    recorder.addEventListener('stop', resolve, { once: true });
  });
  recorder.stop();
  await finished;

  mediaStream?.getTracks().forEach((track) => track.stop());
  await audioContext?.close().catch(() => {});

  const blob = new Blob(recordedChunks, { type: 'audio/webm' });
  const bytes = blob.size;
  const url = URL.createObjectURL(blob);
  const filename = `nexus_audio_${Date.now()}.webm`;

  recorder = null;
  mediaStream = null;
  audioContext = null;
  recordedChunks = [];

  if (bytes === 0) {
    URL.revokeObjectURL(url);
    throw new Error('Gravação vazia — nenhum áudio foi capturado (a aba pode não ter emitido som).');
  }

  const downloadId = await chrome.downloads.download({ url, filename });
  // downloads.download precisa da URL disponivel ate o download comecar; revoga depois.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { bytes, filename, downloadId };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'NEXUS_OFFSCREEN_START_CAPTURE') {
    startCapture(message.streamId)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: String(err?.message || err) }));
    return true;
  }
  if (message.action === 'NEXUS_OFFSCREEN_STOP_CAPTURE') {
    stopCapture()
      .then((result) => sendResponse({ success: true, ...result }))
      .catch((err) => sendResponse({ success: false, error: String(err?.message || err) }));
    return true;
  }
  return false;
});
