/**
 * Site de cada aparicao, diversificacao entre sites e agrupamento (openspec/changes/appearance-diversity-grouping).
 * Regra pura, usada pelo motor, pela importacao e pelo dossie; testada em tests/site-grouping.test.ts.
 *
 * Motivo: no teste real de 2026-09-15, 51 de 64 aparicoes eram da familia Wikipedia/Commons e o limite de
 * paginas enriquecidas era gasto em varias paginas do mesmo site.
 */

// Sufixos de dois niveis mais comuns (sem a Public Suffix List inteira): "blog.exemplo.com.br" -> "exemplo.com.br"
const COMPOUND_SUFFIXES = new Set([
  "com.br", "org.br", "gov.br", "edu.br", "net.br", "art.br", "jus.br", "leg.br", "mil.br",
  "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.jp", "ne.jp", "or.jp",
  "com.mx", "com.ar", "co.in", "co.nz", "com.tr", "com.cn", "co.za", "com.pt",
]);

const WIKIMEDIA_FAMILY = new Set([
  "wikipedia.org", "wikimedia.org", "wikidata.org", "wikiquote.org", "wikisource.org", "wikibooks.org",
  "wikinews.org", "wikiversity.org", "wikivoyage.org", "wiktionary.org", "wikispecies.org", "mediawiki.org",
]);

// Plataformas de hospedagem em que cada subdominio e um autor/site diferente (secao privada da Public Suffix
// List): "attivissimo.blogspot.com" e "apollo8timeline.blogspot.com" sao blogs distintos (teste real de 2026-09-15)
const HOSTING_PLATFORMS = new Set([
  "blogspot.com", "wordpress.com", "github.io", "gitlab.io", "tumblr.com", "substack.com", "medium.com",
  "netlify.app", "vercel.app", "pages.dev", "neocities.org", "wixsite.com", "weebly.com", "blogspot.com.br",
]);

/** Dominio registravel da URL ("pt.m.wikipedia.org" -> "wikipedia.org"); vazio para URL invalida. */
export function siteKeyOf(url: string): string {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
  hostname = hostname.replace(/\.$/, "");
  // IP ou host sem ponto: o proprio host e o site
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":") || !hostname.includes(".")) return hostname;
  const labels = hostname.split(".").filter((l, i, all) => !(i === 0 && all.length > 2 && (l === "www" || l === "m")));
  for (const platform of HOSTING_PLATFORMS) {
    const platformLabels = platform.split(".").length;
    if (labels.length > platformLabels && labels.slice(-platformLabels).join(".") === platform) {
      return labels.slice(-(platformLabels + 1)).join(".");
    }
  }
  const lastTwo = labels.slice(-2).join(".");
  if (COMPOUND_SUFFIXES.has(lastTwo) && labels.length >= 3) return labels.slice(-3).join(".");
  return lastTwo;
}

export function isWikimediaFamily(siteKey: string): boolean {
  return WIKIMEDIA_FAMILY.has(siteKey);
}

/** Codigo de idioma de um subdominio Wikimedia ("pt.m.wikipedia.org" -> "pt"); undefined quando nao ha. */
export function wikimediaLanguageOf(url: string): string | undefined {
  try {
    const labels = new URL(url).hostname.toLowerCase().split(".");
    const first = labels[0];
    if (labels.length >= 3 && /^[a-z]{2,3}(-[a-z]+)?$/.test(first) && !["www", "commons", "m", "meta", "species", "incubator"].includes(first)) {
      return first;
    }
  } catch {
    // URL invalida
  }
  return undefined;
}

/**
 * Um item de cada site por vez, mantendo a ordem de chegada dentro de cada site e a ordem de primeira aparicao
 * dos sites. Com limite, cobre o maior numero de sites distintos.
 */
export function diversifyBySite<T>(items: T[], urlOf: (item: T) => string, limit = Infinity): T[] {
  const queues = new Map<string, T[]>();
  for (const item of items) {
    const key = siteKeyOf(urlOf(item)) || urlOf(item);
    if (!queues.has(key)) queues.set(key, []);
    queues.get(key)!.push(item);
  }
  const lists = Array.from(queues.values());
  const out: T[] = [];
  while (out.length < limit && lists.some((q) => q.length > 0)) {
    for (const q of lists) {
      const next = q.shift();
      if (next !== undefined && out.length < limit) out.push(next);
    }
  }
  return out;
}

export interface SiteGroup<T> {
  siteKey: string;
  isWikimedia: boolean;
  items: T[];
  /** Idiomas distintos (so familia Wikimedia) */
  languages: number;
}

/**
 * Agrupa por site preservando a ordem recebida: a posicao de cada grupo e a do seu primeiro (melhor) item,
 * entao a ordenacao escolhida (mais antiga, mais recente, relevancia) vale para os grupos e dentro deles.
 */
export function groupAppearancesBySite<T>(items: T[], urlOf: (item: T) => string): SiteGroup<T>[] {
  const groups = new Map<string, SiteGroup<T>>();
  const languages = new Map<string, Set<string>>();
  for (const item of items) {
    const url = urlOf(item);
    const siteKey = siteKeyOf(url) || url;
    if (!groups.has(siteKey)) {
      groups.set(siteKey, { siteKey, isWikimedia: isWikimediaFamily(siteKey), items: [], languages: 0 });
      languages.set(siteKey, new Set());
    }
    groups.get(siteKey)!.items.push(item);
    const lang = wikimediaLanguageOf(url);
    if (lang) languages.get(siteKey)!.add(lang);
  }
  return Array.from(groups.values()).map((g) => ({ ...g, languages: g.isWikimedia ? languages.get(g.siteKey)!.size : 0 }));
}

/** Quantidade de sites distintos. */
export function countDistinctSites(urls: string[]): number {
  return new Set(urls.map((u) => siteKeyOf(u) || u)).size;
}
