/**
 * Regras puras da importacao assistida de resultados (openspec/changes/assisted-result-import,
 * openspec/changes/assisted-import-quality).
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

  // Contêiner das paginas que CONTEM a imagem, quando o buscador tem um (verificado no Yandex real em 2026-09-15).
  // Sem contêiner conhecido, a coleta usa a pagina inteira com os filtros abaixo.
  const RESULT_CONTAINERS = {
    yandex: '.CbirSitesList',
  };

  // Dominios do proprio buscador e servicos auxiliares (login, CDN, ajuda, anuncios)
  const EXCLUDED_HOSTS = [
    'google.com', 'google.com.br', 'gstatic.com', 'googleusercontent.com', 'googleadservices.com', 'doubleclick.net', 'youtube.com',
    'tineye.com', 'yandex.com', 'yandex.ru', 'yandex.net', 'ya.ru', 'bing.com', 'microsoft.com', 'live.com', 'msn.com',
    'baidu.com', 'bdimg.com', 'bdstatic.com', 'lenso.ai', 'accounts.google.com', 'support.google.com', 'policies.google.com',
  ];

  // Parametros de rastreamento removidos (nao mudam a pagina)
  const TRACKING_PARAMS = /^(utm_[a-z]+|yclid|fbclid|gclid|msclkid)$/i;
  // Link direto para arquivo de imagem nao e pagina onde a imagem aparece
  const IMAGE_FILE = /\.(jpe?g|png|gif|webp|avif|svg|bmp)$/i;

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

  /** Seletor CSS do contêiner de resultados do buscador, ou null. */
  function containerSelectorFor(engine) {
    return RESULT_CONTAINERS[engine] || null;
  }

  /** Desembrulha redirecionadores comuns (google.com/url?q=) */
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
   * Filtra os hrefs coletados na pagina: so http/https, fora dos dominios do buscador, sem arquivos de
   * imagem, sem parametros de rastreamento e fragmento, sem duplicatas, ate MAX_LINKS.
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
      if (IMAGE_FILE.test(url.pathname)) continue;
      for (const key of Array.from(url.searchParams.keys())) {
        if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
      }
      url.hash = '';
      const normalized = url.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      out.push(normalized);
      if (out.length >= MAX_LINKS) break;
    }
    return out;
  }

  root.NexusSearchResults = {
    detectResultPage,
    filterResultLinks,
    containerSelectorFor,
    MAX_LINKS,
    ENGINE_LABELS: Object.fromEntries(ENGINES.map((e) => [e.engine, e.label])),
  };
})(typeof self !== 'undefined' ? self : globalThis);
