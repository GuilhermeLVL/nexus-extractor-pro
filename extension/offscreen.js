// Nexus Extractor Pro — Offscreen Processing Worker (Manifest V3 - RNF-01)
// Executa manipulação pesada de ArrayBuffers, compactação JSZip assíncrona
// e desfragmentação de streaming sem bloquear a thread da página ou popup.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target !== 'offscreen') return;

  if (message.action === 'CREATE_BATCH_ZIP') {
    handleBatchZipCreation(message.items, message.zipName || 'nexus_media_export.zip')
      .then((dataUrl) => {
        sendResponse({ success: true, dataUrl });
      })
      .catch((err) => {
        console.error('[Offscreen] Erro ao empacotar ZIP:', err);
        sendResponse({ success: false, error: err.message });
      });
    return true; // async
  }
});

async function handleBatchZipCreation(items, zipName) {
  if (!items || items.length === 0) {
    throw new Error('Nenhum item fornecido para empacotamento.');
  }

  // Utiliza JSZip carregado no documento offscreen
  const zip = new JSZip();
  const folder = zip.folder('nexus_export') || zip;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    try {
      if (item.dataUrl) {
        // Base64 direto
        const base64Data = item.dataUrl.split(',')[1];
        folder.file(item.filename || `media_${i + 1}.jpg`, base64Data, { base64: true });
      } else if (item.url) {
        // Fetch via background privileges
        const res = await fetch(item.url);
        if (res.ok) {
          const blob = await res.blob();
          folder.file(item.filename || `media_${i + 1}.jpg`, blob);
        }
      }
    } catch (e) {
      console.warn(`[Offscreen] Falha ao adicionar item ${i}:`, e);
    }
  }

  const contentBlob = await zip.generateAsync({
    type: 'blob',
    // Midias (JPEG/PNG/WebP/MP4) ja sao comprimidas: DEFLATE ganhava 0,35% e levava 5,3 s para
    // 300 imagens (benchmark CA-01); STORE levou 774 ms no Chromium com o mesmo lote.
    compression: 'STORE',
  });

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(contentBlob);
  });
}
