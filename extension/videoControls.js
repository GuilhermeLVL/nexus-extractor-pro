/**
 * Nexus Extractor Pro — regras dos controles de video (openspec/changes/video-hud-reliability).
 *
 * Fonte unica: carregado antes do content.js (manifest.json), importado pelo UniversalVideoController
 * do Lightbox e testado em Node com este mesmo arquivo (tests/video-controls.test.ts).
 */
(function (root) {
  const DEFAULT_FPS = 30;

  /** Novo currentTime apos avancar/recuar quadros. Duracao invalida (NaN/Infinity) nao limita. */
  function stepTime(current, frames, fps, duration) {
    const safeFps = Number.isFinite(fps) && fps > 0 ? fps : DEFAULT_FPS;
    const base = Number.isFinite(current) && current > 0 ? current : 0;
    const next = base + frames / safeFps;
    const upper = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
    return Math.max(0, Math.min(upper, next));
  }

  /**
   * O boost via Web Audio (createMediaElementSource) silencia o audio de video de outra origem sem
   * CORS, e isso nao tem volta para o elemento. So libera quando o audio pode ser roteado.
   */
  function canBoostAudio(videoSrc, pageOrigin, crossOriginAttr) {
    if (!videoSrc) return { ok: false, reason: 'Video sem fonte carregada' };
    if (/^(blob|data):/i.test(videoSrc)) return { ok: true };
    let origin;
    try {
      origin = new URL(videoSrc, pageOrigin).origin;
    } catch {
      return { ok: false, reason: 'URL do video invalida' };
    }
    if (origin === pageOrigin) return { ok: true };
    if (crossOriginAttr !== null && crossOriginAttr !== undefined) return { ok: true };
    return { ok: false, reason: 'Video de outra origem sem CORS: o boost silenciaria o audio' };
  }

  /** Tempo para onde voltar no loop A-B (null quando nao ha loop valido ou ainda nao passou de B). */
  function nextLoopTime(current, a, b) {
    if (a === null || b === null || a === undefined || b === undefined || !(b > a)) return null;
    return current >= b ? a : null;
  }

  /** fps a partir de duas amostras de requestVideoFrameCallback (presentedFrames/mediaTime). */
  function fpsFromSamples(first, last) {
    if (!first || !last) return null;
    const frames = last.presentedFrames - first.presentedFrames;
    const seconds = last.mediaTime - first.mediaTime;
    if (!(frames > 0) || !(seconds > 0)) return null;
    const fps = frames / seconds;
    return fps >= 1 && fps <= 240 ? Math.round(fps) : null;
  }

  root.NexusVideoControls = { DEFAULT_FPS, stepTime, canBoostAudio, nextLoopTime, fpsFromSamples };
})(typeof self !== 'undefined' ? self : globalThis);
