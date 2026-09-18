/**
 * Conformidade de robots.txt (RFC 9309) e fetch educado (rate-limit honesto + backoff) para o
 * scraping server-side de paginas-fonte de terceiros (relatorio 02, item imediato 5).
 */
import { isScrapingAllowed, _resetRobotsCacheForTests } from '../src/services/security/robotsGuard';
import { politeFetch, ScrapeRateLimitedError } from '../src/services/security/politeScrapeFetch';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    console.log(`  [FAIL] ${name} ${detail}`);
  }
}

const fakeFetch = (robotsTxtByOrigin: Record<string, string | number>) =>
  (async (url: string) => {
    const origin = new URL(url).origin;
    const entry = robotsTxtByOrigin[origin];
    if (entry === undefined || entry === 404) return new Response('not found', { status: 404 });
    if (typeof entry === 'number') return new Response('', { status: entry });
    return new Response(entry, { status: 200 });
  }) as unknown as typeof fetch;

async function run() {
  console.log('\n[robots-guard] isScrapingAllowed');
  _resetRobotsCacheForTests();

  check(
    'sem robots.txt (404) permite tudo',
    await isScrapingAllowed('https://sem-robots.example.com/artigo', 'NexusBot', fakeFetch({})),
  );

  check(
    'robots.txt vazio/200 permite tudo',
    await isScrapingAllowed('https://vazio.example.com/artigo', 'NexusBot', fakeFetch({ 'https://vazio.example.com': '' })),
  );

  _resetRobotsCacheForTests();
  const disallowAll = { 'https://bloqueado.example.com': 'User-agent: *\nDisallow: /' };
  check(
    'Disallow: / bloqueia qualquer caminho',
    !(await isScrapingAllowed('https://bloqueado.example.com/artigo', 'NexusBot', fakeFetch(disallowAll))),
  );

  _resetRobotsCacheForTests();
  const disallowPath = { 'https://parcial.example.com': 'User-agent: *\nDisallow: /privado/\nAllow: /' };
  check(
    'caminho fora do Disallow especifico e permitido',
    await isScrapingAllowed('https://parcial.example.com/artigo', 'NexusBot', fakeFetch(disallowPath)),
  );
  check(
    'caminho dentro do Disallow especifico e bloqueado',
    !(await isScrapingAllowed('https://parcial.example.com/privado/x', 'NexusBot', fakeFetch(disallowPath))),
  );

  _resetRobotsCacheForTests();
  check(
    'robots.txt inacessivel (fetch lanca) nao bloqueia',
    await isScrapingAllowed(
      'https://instavel.example.com/artigo',
      'NexusBot',
      (async () => {
        throw new Error('DNS falhou');
      }) as unknown as typeof fetch,
    ),
  );

  _resetRobotsCacheForTests();
  let robotsFetchCount = 0;
  const countingFetch = (async (url: string) => {
    robotsFetchCount++;
    return new Response('User-agent: *\nDisallow: /x', { status: 200 });
  }) as unknown as typeof fetch;
  await isScrapingAllowed('https://cache.example.com/a', 'NexusBot', countingFetch);
  await isScrapingAllowed('https://cache.example.com/b', 'NexusBot', countingFetch);
  check(`cache em memoria evita rebuscar o mesmo dominio (${robotsFetchCount} fetch(es))`, robotsFetchCount === 1);

  console.log('\n[polite-scrape-fetch] politeFetch');

  const ok200 = (async () => new Response('ok', { status: 200 })) as unknown as typeof fetch;
  const res = await politeFetch('https://ok.example.com/', {}, { fetchImpl: ok200 });
  check('resposta 200 passa direto', res.status === 200);

  {
    const res429 = (async () => new Response('', { status: 429, headers: { 'retry-after': '30' } })) as unknown as typeof fetch;
    try {
      await politeFetch('https://limitado.example.com/', {}, { fetchImpl: res429, retries: 2 });
      check('429 deveria lancar', false);
    } catch (err) {
      check(
        '429 lanca ScrapeRateLimitedError com o tempo de espera, sem tentar de novo',
        err instanceof ScrapeRateLimitedError && err.retryAfterSeconds === 30,
        `-> ${(err as any)?.constructor?.name}: ${(err as any)?.message}`,
      );
    }
  }

  {
    let attempts = 0;
    const flaky = (async () => {
      attempts++;
      if (attempts < 3) return new Response('', { status: 503 });
      return new Response('ok', { status: 200 });
    }) as unknown as typeof fetch;
    const res = await politeFetch('https://instavel-503.example.com/', {}, { fetchImpl: flaky, retries: 3 });
    check(`5xx tenta de novo com backoff ate funcionar (${attempts} tentativas)`, res.status === 200 && attempts === 3);
  }

  {
    let attempts = 0;
    const alwaysDown = (async () => {
      attempts++;
      return new Response('', { status: 502 });
    }) as unknown as typeof fetch;
    try {
      await politeFetch('https://sempre-fora.example.com/', {}, { fetchImpl: alwaysDown, retries: 1 });
      check('deveria esgotar as tentativas e lancar', false);
    } catch (err: any) {
      check(`esgota as tentativas configuradas (${attempts} tentativas, limite 1+1)`, attempts === 2 && /HTTP 502/.test(err?.message || ''));
    }
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
