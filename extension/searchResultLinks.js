/**
 * Regras puras da importacao assistida de resultados (openspec/changes/assisted-result-import).
 * Carregado como content script antes do content.js e testado em Node (tests/search-result-links.test.ts).
 *
 * So identifica paginas de RESULTADO e filtra links; quem decide coletar e o usuario (clique no botao).
 */
(function (root) {
  const ENGINES = [
    { engine: 'google_lens', label: 'Google Lens', hosts: ['lens.google.com'], resultPath: /./ },
    { engine: 'google_lens', label: 'Google Lens', hosts: ['google.com'], resultPath: /^\/search/, requireParam: /(?:[?&]udm=26|[?&]vsrid=|[?&]lns_)/ },
    { engine: 'tineye', label: 'TinEye', hosts: ['tineye.com'], resultPath: /^\/search/ },
    { engine: 'yandex', label: 'Yandex', hosts: ['yandex.com', 'yandex.ru'], resultPath: /^\/images\/search/, requireParam: /(?:rpt=imageview|cbir_id=)/ },
    { engine: 'bing', label: 'Bing', hosts: ['bing.com'], resultPath: /^\/images\/(search|searchbyimage)/, requireParam: /(?:view=detailv2|sbisrc=|cbir=|iss=sbi)/ },
    { engine: 'baidu', label: 'Baidu', hosts: ['graph.baidu.com'], resultPath: /^\/(s|pcpage\/similar)/ },
    { engine: 'lenso', label: 'Lenso', hosts: ['lenso.ai'], resultPath: /\/(search|results?)/ },
  ];

  // Dominios do proprio buscador e servicos auxiliares (login, CDN, ajuda, anuncios)
  const EXCLUDED_HOSTS = [
    'google.com', 'google.com.br', 'gstatic.com', 'googleusercontent.com', 'googleadservices.com', 'doubleclick.net', 'youtube.com',
    'tineye.com', 'yandex.com', 'yandex.ru', 'yandex.net', 'ya.ru', 'bing.com', 'microsoft.com', 'live.com', 'msn.com',
    'baidu.com', 'bdimg.com', 'bdstatic.com', 'lenso.ai', 'accounts.google.com', 'support.google.com', 'policies.google.com',
  ];

  const MAX_LINKS = 30;

  const matchesHost = (hostname, domain) => hostname === domain || hostname.endsWith(`.${domain}`);

  /** Buscador e rotulo quando a URL e uma pagina de resultados suportada; null nos demais casos. */
  function detectResultPage(href) {
    let url;
    try {
      url = new URL(href);
    } catch {
      return null;
    }
    for (const rule of ENGINES) {
      if (!rule.hosts.some((h) => matchesHost(url.hostname, h))) continue;
      if (!rule.resultPath.test(url.pathname)) continue;
      if (rule.requireParam && !rule.requireParam.test(url.search)) continue;
      return { engine: rule.engine, label: rule.label };
    }
    return null;
  }

  /** Desembrulha redirecionadores comuns (google.com/url?q=, bing.com/ck/a?u=) */
  function unwrapRedirect(href) {
    try {
      const url = new URL(href);
      if (matchesHost(url.hostname, 'google.com') && url.pathname === '/url') {
        return url.searchParams.get('q') || url.searchParams.get('url') || href;
      }
      return href;
    } catch {
      return href;
    }
  }

  /**
   * Filtra os hrefs coletados na pagina: so http/https, fora dos dominios do buscador,
   * sem fragmento, sem duplicatas, ate MAX_LINKS.
   */
  function filterResultLinks(hrefs) {
    const out = [];
    const seen = new Set();
    for (const raw of hrefs || []) {
      if (typeof raw !== 'string') continue;
      const candidate = unwrapRedirect(raw.trim());
      let url;
      try {
        url = new URL(candidate);
      } catch {
        continue;
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (EXCLUDED_HOSTS.some((d) => matchesHost(url.hostname, d))) continue;
      url.hash = '';
      const normalized = url.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      out.push(normalized);
      if (out.length >= MAX_LINKS) break;
    }
    return out;
  }

  root.NexusSearchResults = { detectResultPage, filterResultLinks, MAX_LINKS, ENGINE_LABELS: Object.fromEntries(ENGINES.map((e) => [e.engine, e.label])) };
})(typeof self !== 'undefined' ? self : globalThis);
