/**
 * Nexus Extractor Pro — regras de "upgrade" de URL de imagem (alta resolucao).
 *
 * Carregado antes do content.js (manifest.json) e testado em Node com o mesmo arquivo
 * publicado (tests/media-url-rules.test.ts). Toda regra devolve tambem a URL original:
 * se o candidato de alta resolucao nao existir, o dock ainda tem uma URL valida.
 */
(function (root) {
  const REDDIT_FILE_RE = /(?:^|-v0-)([a-z0-9]+)\.(jpe?g|png|gif|webp)$/i;

  function upgradeImageUrl(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return { src: url, original: '' };
    }

    const host = parsed.hostname;
    let candidate = url;

    // Reddit: preview.redd.it/<slug>-v0-<id>.<ext>?width=...&s=... e assinado.
    // i.redd.it so conhece /<id>.<ext>; manter o slug devolve 403 em 4 de 4 casos
    // (audit/evidence/analysis-coverage/reddit-url-probe-2026-09-14.md).
    if (host === 'preview.redd.it') {
      const file = parsed.pathname.split('/').pop() || '';
      const match = file.match(REDDIT_FILE_RE);
      if (match) candidate = `https://i.redd.it/${match[1]}.${match[2]}`;
    }

    // X/Twitter: name=orig existe, mas da 404 quando o format pedido difere do original.
    if (host === 'pbs.twimg.com' && parsed.pathname.startsWith('/media/')) {
      const next = new URL(url);
      next.searchParams.set('name', 'orig');
      candidate = next.href;
    }

    // Pinterest: /originals/ pode ter extensao diferente da miniatura.
    if (/(^|\.)pinimg\.com$/.test(host)) {
      candidate = url.replace(/\/(?:236x|474x|564x|736x)\//, '/originals/');
    }

    return { src: candidate, original: candidate !== url ? url : '' };
  }

  root.NexusMediaUrlRules = { upgradeImageUrl };
})(typeof self !== 'undefined' ? self : globalThis);
