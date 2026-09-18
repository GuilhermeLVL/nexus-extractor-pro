/**
 * Conformidade de robots.txt para o scraping server-side de paginas-fonte de terceiros
 * (RFC 9309). So se aplica a rotas que o proprio servidor busca em nome do usuario
 * (`scrapeForensicSource`, `scrapeWebSource` em server.ts) — os 8 buscadores reversos do
 * dossie (`WebSearchActions.tsx`) sao 100% client-side e abrem aba, sem fetch do Nexus contra
 * eles, entao robots.txt nao se aplica la.
 */
import robotsParser from 'robots-parser';

interface RobotsCacheEntry {
  robots: ReturnType<typeof robotsParser> | null;
  fetchedAt: number;
}

const CACHE_TTL_MS = 60 * 60 * 1000;
const cache = new Map<string, RobotsCacheEntry>();

async function getRobots(origin: string, fetchFn: typeof fetch): Promise<ReturnType<typeof robotsParser> | null> {
  const cached = cache.get(origin);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.robots;
  }

  const robotsUrl = `${origin}/robots.txt`;
  let robots: ReturnType<typeof robotsParser> | null;
  try {
    const resp = await fetchFn(robotsUrl, { signal: AbortSignal.timeout(5000) });
    // Sem robots.txt (404/erro) equivale a "tudo permitido" (RFC 9309 §2.3.1.4).
    const body = resp.ok ? await resp.text() : '';
    robots = robotsParser(robotsUrl, body);
  } catch {
    // robots.txt inacessivel (timeout, DNS, rede): nao bloqueia o scraping por causa disso —
    // mesma postura de tolerancia ja usada no resto do scraper para fontes instaveis — mas
    // tambem nao afirma ter verificado; fica registrado como null (permitido por omissao).
    robots = null;
  }
  cache.set(origin, { robots, fetchedAt: Date.now() });
  return robots;
}

/**
 * Verifica se `targetUrl` pode ser raspada por `userAgent` segundo o robots.txt do dominio.
 * Retorna `true` (permitido) quando o robots.txt nao existe, nao pode ser lido, ou nao
 * desautoriza explicitamente o caminho — nunca lanca.
 */
export async function isScrapingAllowed(targetUrl: string, userAgent: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  let origin: string;
  try {
    origin = new URL(targetUrl).origin;
  } catch {
    return true; // URL invalida: quem chama ja trata isso separadamente antes de raspar.
  }

  const robots = await getRobots(origin, fetchFn);
  if (!robots) return true;
  return robots.isAllowed(targetUrl, userAgent) !== false;
}

/** Only for tests: limpa o cache de robots.txt em memoria entre casos. */
export function _resetRobotsCacheForTests(): void {
  cache.clear();
}
