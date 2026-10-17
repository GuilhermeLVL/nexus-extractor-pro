/**
 * Integracao das rotas do dossie (openspec/changes/dossier-v2-completion, task 6.2 de
 * dossier-intelligence-engine). Sobe createApp() numa porta efemera, sem rede e sem chaves:
 * fetch e IA sao injetados.
 */
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';

process.env.NEXUS_NO_AUTOSTART = '1';
process.env.GEMINI_API_KEY = '';
process.env.GOOGLE_VISION_API_KEY = '';
process.env.SERPAPI_KEY = '';

import { MockLanguageModelV4 } from 'ai/test';
import { createLlmGateway, type LlmGateway } from '../src/services/llm/gateway';
import type { ModelEntry } from '../src/services/llm/catalog';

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

// PNG 1x1 real
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const DATA_URL = `data:image/png;base64,${PNG_BASE64}`;
const EXPECTED_SHA = crypto.createHash('sha256').update(Buffer.from(PNG_BASE64, 'base64')).digest('hex');

const networkCalls: string[] = [];
const offlineFetch = (async (url: any) => {
  networkCalls.push(String(url));
  throw new Error('rede desativada no teste');
}) as unknown as typeof fetch;

async function run() {
  const realFetch = globalThis.fetch;
  const { createApp } = await import('../server');

  const start = async (llm: LlmGateway) => {
    const app = createApp({ fetchFn: offlineFetch, wikiFetch: offlineFetch, llm, env: {} });
    const listener = app.listen(0, '127.0.0.1');
    await new Promise<void>((r) => listener.once('listening', () => r()));
    const { port } = listener.address() as AddressInfo;
    // Fecha conexoes keep-alive antes de encerrar (process.exit com handles abertos quebra no Windows)
    const server = {
      close: () =>
        new Promise<void>((resolve) => {
          listener.closeAllConnections?.();
          listener.close(() => resolve());
        }),
    };
    const post = async (route: string, body: unknown) => {
      const res = await realFetch(`http://127.0.0.1:${port}${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: res.status, json: (await res.json()) as any };
    };
    return { server, post };
  };

  // Gateway real (roteamento, validacao Zod, fallback) com modelo falso do AI SDK
  const FAKE: ModelEntry[] = [
    { id: 'groq:fake-vision', provider: 'groq', model: 'fake-vision', vision: true, strictJson: true, price: { input: 0.1, output: 0.2 } },
    { id: 'groq:fake-text', provider: 'groq', model: 'fake-text', vision: false, strictJson: true, price: { input: 0.1, output: 0.2 } },
  ];
  const fakeGateway = (doGenerate: () => Promise<any>) => {
    const model = new MockLanguageModelV4({ doGenerate });
    return createLlmGateway({ models: () => FAKE, languageModel: () => model, log: () => {} });
  };
  const reply = (text: string) => async () => ({
    content: [{ type: 'text' as const, text }],
    finishReason: { unified: 'stop' as const, raw: 'stop' },
    usage: { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } },
    warnings: [],
  });
  const noAi = createLlmGateway({ models: () => [], languageModel: () => { throw new Error('sem modelo'); }, log: () => {} });

  console.log('\n[dossier-endpoints] /api/dossier/track');
  {
    const { server, post } = await start(noAi);
    const empty = await post('/api/dossier/track', {});
    check('corpo vazio -> 400 BAD_REQUEST', empty.status === 400 && empty.json.code === 'BAD_REQUEST', JSON.stringify(empty));

    const tracked = await post('/api/dossier/track', { imageUrl: DATA_URL, title: 'pixel' });
    const d = tracked.json.dossier;
    check('200 com dossie v2', tracked.status === 200 && tracked.json.success === true && d?.schemaVersion === '2.0');
    check('sha256 dos bytes igual ao calculado localmente', d?.target?.fingerprints?.sha256 === EXPECTED_SHA, d?.target?.fingerprints?.sha256);
    const fields = (d?.unverifiedOrUnavailable || []).map((u: any) => u.field);
    check('sem chave: google_lens indisponivel', fields.includes('google_lens'), JSON.stringify(fields));
    check('sem chave: google_vision indisponivel', fields.includes('google_vision'), JSON.stringify(fields));
    check('sem aparicoes inventadas', Array.isArray(d?.webAppearances) && d.webAppearances.length === 0);
    check('origem indeterminada', d?.originProvenance?.dateConfidenceLevel === 'indeterminate');
    check('auditStatus parcial', d?.stats?.auditStatus === 'partial_unverified');
    await server.close();
  }

  console.log('\n[dossier-endpoints] /api/dossier/generate');
  {
    const { server, post } = await start(noAi);
    const gen = await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel de teste' });
    check('sem chave: 200 com campos v1 de evidencia', gen.status === 200 && typeof gen.json.markdownDossier === 'string');
    check('sem chave: v1 marca ai indisponivel', (gen.json.unavailable || []).some((u: any) => u.field === 'ai'));
    check('sem chave: dossierV2 presente', gen.json.dossierV2?.schemaVersion === '2.0');
    check('sem chave: dossierV2 registra limitacao ai', (gen.json.dossierV2?.unverifiedOrUnavailable || []).some((u: any) => u.field === 'ai'));
    check('dossierV2 com sha256 real', gen.json.dossierV2?.target?.fingerprints?.sha256 === EXPECTED_SHA);
    check('sem aiUsed quando nao ha IA', !gen.json.aiUsed);

    const lens = await post('/api/lens-investigate', { imageUrl: DATA_URL, title: 'Pixel de teste' });
    check('Lens continua sem dossierV2 (nao espera rastreamento)', lens.status === 200 && lens.json.dossierV2 === undefined);
    await server.close();
  }
  {
    const throwingAi = fakeGateway(async () => { throw new Error('quota exceeded 429'); });
    const { server, post } = await start(throwingAi);
    const gen = await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel de teste' });
    const timeline = gen.json.provenanceTimeline || [];
    check('erro do modelo: aiError informado', typeof gen.json.aiError === 'string' && /Cota|quota/i.test(gen.json.aiError), gen.json.aiError);
    check('erro do modelo: nenhum item ai-inference', !timeline.some((t: any) => t.origin === 'ai-inference'));
    check('erro do modelo: dossierV2 registra limitacao ai', (gen.json.dossierV2?.unverifiedOrUnavailable || []).some((u: any) => u.field === 'ai'));
    await server.close();
  }
  {
    const jsonAi = fakeGateway(
      reply(
        JSON.stringify({
          entityName: 'Pixel',
          entityConfidence: 'baixa',
          contextSummary: 'Imagem de um pixel.',
          category: 'Arte Digital',
          earliestDateEstimate: '',
          primarySourceEstimate: '',
          detectedText: [],
          colorPalette: ['#000000'],
          provenanceTimeline: [{ period: '2020', event: 'Evento sugerido', description: 'x', sourceType: 'original' }],
          publicSentimentSummary: { dominantSentiment: '', overallTone: '', summaryText: '', topicClusters: [] },
        })
      )
    );
    const { server, post } = await start(jsonAi);
    const gen = await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel de teste' });
    const aiItems = (gen.json.provenanceTimeline || []).filter((t: any) => t.origin === 'ai-inference');
    check('modelo respondeu: aiUsed true', gen.json.aiUsed === true);
    check('modelo respondeu: itens do modelo rotulados ai-inference', aiItems.length === 1, JSON.stringify(gen.json.provenanceTimeline));
    check('modelo respondeu: entidade marcada como inferida', /Inferido/.test(gen.json.entityBasis || ''), gen.json.entityBasis);
    check('modelo respondeu: dossierV2 sem limitacao ai', !(gen.json.dossierV2?.unverifiedOrUnavailable || []).some((u: any) => u.field === 'ai'));
    await server.close();
  }
  {
    // Duas etapas: aiMode "skip" devolve as evidencias sem esperar o modelo (IA local pode levar minutos)
    let modelCalls = 0;
    const countingAi = fakeGateway(async () => { modelCalls++; return reply('{}')(); });
    const { server, post } = await start(countingAi);
    const first = await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel', aiMode: 'skip' });
    check('etapa 1: evidencias sem chamar o modelo', first.status === 200 && modelCalls === 0 && first.json.aiUsed !== true, `chamadas=${modelCalls}`);
    check('etapa 1: avisa que a IA vem depois e qual modelo', first.json.aiPending === true && first.json.aiPendingModel === 'groq:fake-vision');
    check('etapa 1: sha256 ja presente', first.json.forensicMetadata?.sha256 === EXPECTED_SHA || JSON.stringify(first.json).includes(EXPECTED_SHA));
    await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel' });
    check('etapa 2: sem aiMode o modelo e chamado', modelCalls === 1, `chamadas=${modelCalls}`);
    await server.close();
  }

  // Provedores gratuitos (openspec/changes/free-provenance-providers) com fetch roteado por URL
  const PAGE_HTML = '<html><head><title>Pagina de teste</title></head><body><p>Texto.</p></body></html>';
  const scripted = (routes: Array<[RegExp, (url: string) => any]>, calls: string[]) =>
    (async (url: any) => {
      const u = String(url);
      calls.push(u);
      const route = routes.find(([re]) => re.test(u));
      if (!route) throw new Error(`rota nao simulada: ${u}`);
      const body = route[1](u);
      if (typeof body === 'string') return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
  const startWith = async (fetchFn: typeof fetch, env: Record<string, string>) => {
    const app = createApp({ fetchFn, wikiFetch: offlineFetch, llm: noAi, env });
    const listener = app.listen(0, '127.0.0.1');
    await new Promise<void>((r) => listener.once('listening', () => r()));
    const { port } = listener.address() as AddressInfo;
    return {
      close: () => new Promise<void>((resolve) => { listener.closeAllConnections?.(); listener.close(() => resolve()); }),
      post: async (route: string, body: unknown) => {
        const res = await realFetch(`http://127.0.0.1:${port}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        return { status: res.status, json: (await res.json()) as any };
      },
    };
  };
  const EXPECTED_SHA1 = crypto.createHash('sha1').update(Buffer.from(PNG_BASE64, 'base64')).digest('hex');

  console.log('\n[dossier-endpoints] Wikimedia Commons + URLs do usuario');
  {
    const calls: string[] = [];
    const fetchFn = scripted(
      [
        [/list=allimages/, () => ({ query: { allimages: [{ name: 'Pixel_teste.png', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Pixel_teste.png', timestamp: '2020-01-01T00:00:00Z' }] } })],
        [/prop=globalusage/, () => ({ query: { pages: [{ imageinfo: [{ timestamp: '2015-03-04T05:06:07Z', user: 'Autor' }], globalusage: [{ wiki: 'pt.wikipedia.org', title: 'Pixel', url: 'https://pt.wikipedia.org/wiki/Pixel' }] }] } })],
        [/web\.archive\.org\/cdx/, () => []],
        // Artigo declara data MAIS ANTIGA que o envio: nao pode virar data do ativo
        [/^https:\/\/pt\.wikipedia\.org/, () => '<html><head><meta property="article:published_time" content="2001-01-01T00:00:00Z"><title>Pixel</title></head><body>x</body></html>'],
        // Pagina importada do buscador declara data MUITO antiga: nao pode virar origem (so e "mention")
        [/^https:\/\/blog\.exemplo\.test\/tineye/, () => '<html><head><meta property="article:published_time" content="1999-01-01T00:00:00Z"><title>Blog antigo</title></head><body>x</body></html>'],
        [/^https:\/\/(commons\.wikimedia\.org\/wiki|blog\.exemplo\.test)/, () => PAGE_HTML],
      ],
      calls
    );
    const srv = await startWith(fetchFn, { NEXUS_CONTACT: 'contato@exemplo.test' });
    const r = await srv.post('/api/dossier/track', {
      imageUrl: DATA_URL,
      userProvidedUrls: [
        'https://blog.exemplo.test/post',
        'javascript:alert(1)',
        { url: 'https://blog.exemplo.test/tineye', engine: 'tineye' },
        { url: 'https://blog.exemplo.test/lens', engine: 'google_lens' },
        { url: 'https://blog.exemplo.test/desconhecido', engine: 'buscador-inventado' },
        { url: 'javascript:alert(2)', engine: 'tineye' },
      ],
    });
    const d = r.json.dossier;
    const apps: any[] = d?.webAppearances || [];
    const commonsFile = apps.find((a) => a.url === 'https://commons.wikimedia.org/wiki/File:Pixel_teste.png');
    check('commons: consulta pelo SHA-1 dos bytes', calls.some((u) => u.includes(`aisha1=${EXPECTED_SHA1}`)));
    check('commons: pagina do arquivo como exact_image', commonsFile?.matchType === 'exact_image' && commonsFile?.source === 'wikimedia_commons', JSON.stringify(commonsFile));
    check('commons: data do envio original rotulada commons_upload', commonsFile?.datePublished === '2015-03-04T05:06:07Z' && commonsFile?.dateConfidence === 'commons_upload');
    const usage = apps.find((a) => a.url === 'https://pt.wikipedia.org/wiki/Pixel');
    check('commons: artigo que usa o arquivo listado', usage?.source === 'wikimedia_commons');
    check('commons: artigo sem data (data do artigo nao prova a imagem)', usage && !usage.datePublished && usage.dateConfidence === 'indeterminate', JSON.stringify(usage));
    check('commons: artigo nao e raspado', !calls.some((u) => u.startsWith('https://pt.wikipedia.org')));
    check('commons: origem = envio ao Commons (nao a data declarada do artigo)', d?.originProvenance?.dateConfidenceLevel === 'commons_upload' && String(d?.originProvenance?.earliestDetectedDate).startsWith('2015-03-04'), JSON.stringify(d?.originProvenance));
    check('usuario: URL informada marcada user_provided', apps.some((a) => a.url === 'https://blog.exemplo.test/post' && a.source === 'user_provided'));
    check('usuario: esquema nao http ignorado', !apps.some((a) => String(a.url).startsWith('javascript:')));
    check('importado: {url, engine:tineye} -> found_via_tineye', apps.some((a) => a.url === 'https://blog.exemplo.test/tineye' && a.source === 'found_via_tineye'));
    check('importado: {url, engine:google_lens} -> found_via_google_lens', apps.some((a) => a.url === 'https://blog.exemplo.test/lens' && a.source === 'found_via_google_lens'));
    check('importado: buscador desconhecido vira user_provided', apps.some((a) => a.url === 'https://blog.exemplo.test/desconhecido' && a.source === 'user_provided'));
    const oldImported = apps.find((a) => a.url === 'https://blog.exemplo.test/tineye');
    check('importado: data da propria pagina aparece na aparicao', String(oldImported?.datePublished || '').startsWith('1999-01-01'), JSON.stringify(oldImported));
    check('importado: data antiga NAO vira origem (origem segue no Commons)', String(d?.originProvenance?.earliestDetectedDate).startsWith('2015-03-04'), JSON.stringify(d?.originProvenance));
    check('importado: nao marcado como aparicao externa mais antiga', !(d?.timelineOfAppearances || []).some((e: any) => e.url === 'https://blog.exemplo.test/tineye' && e.sourceType === 'origin'));
    // commons.wikimedia.org + pt.wikipedia.org -> wikimedia.org e wikipedia.org; blog.exemplo.test -> exemplo.test
    check('sites distintos contados por dominio registravel', d?.stats?.distinctSites === 3, String(d?.stats?.distinctSites));
    check('relatorio Markdown informa os sites distintos', /em 3 site\(s\) distinto\(s\)/.test(d?.markdownExecutiveReport || ''));
    check('busca manual: links do TinEye e Lens ausentes para data: URL', d?.manualSearchLinks === undefined);
    check('sem chave SerpApi: nenhuma chamada ao serpapi.com', !calls.some((u) => u.includes('serpapi.com')));
    await srv.close();
  }

  console.log('\n[dossier-endpoints] SerpApi gratuito (cota e cache)');
  {
    // imagem em dominio .invalid: o download falha sem rede; o Lens so precisa da URL publica
    const IMG = 'https://imagem.invalid/foto.jpg';
    const callsZero: string[] = [];
    const zero = scripted(
      [
        [/serpapi\.com\/account\.json/, () => ({ total_searches_left: 0, searches_per_month: 250, plan_renewal_date: '2026-10-01' })],
        [/serpapi\.com\/search\.json/, () => ({ visual_matches: [] })],
        [/web\.archive\.org\/cdx/, () => []],
      ],
      callsZero
    );
    const srv0 = await startWith(zero, { SERPAPI_KEY: 'chave-teste' });
    const r0 = await srv0.post('/api/dossier/track', { imageUrl: IMG });
    const d0 = r0.json.dossier;
    check('cota 0: limitacao "esgotada" com data de renovacao', (d0?.unverifiedOrUnavailable || []).some((u: any) => u.field === 'google_lens' && /esgotada.*2026-10-01/.test(u.reason)), JSON.stringify(d0?.unverifiedOrUnavailable));
    check('cota 0: nao chama a busca do Lens', !callsZero.some((u) => u.includes('search.json')));
    check('cota 0: cota exposta no dossie', d0?.providerQuota?.searchesLeft === 0 && d0?.providerQuota?.checked === true);
    check('busca manual: links para URL publica', /tineye\.com\/search/.test(d0?.manualSearchLinks?.tineye || '') && /lens\.google\.com/.test(d0?.manualSearchLinks?.googleLens || ''));
    await srv0.close();

    const callsLeft: string[] = [];
    const left = scripted(
      [
        [/serpapi\.com\/account\.json/, () => ({ total_searches_left: 42 })],
        [/serpapi\.com\/search\.json/, () => ({ visual_matches: [{ link: 'https://noticia.exemplo.test/materia', title: 'Materia' }] })],
        [/web\.archive\.org\/cdx/, () => []],
        [/noticia\.exemplo\.test/, () => PAGE_HTML],
      ],
      callsLeft
    );
    const srv1 = await startWith(left, { SERPAPI_KEY: 'chave-teste' });
    const r1 = await srv1.post('/api/dossier/track', { imageUrl: IMG });
    const r2 = await srv1.post('/api/dossier/track', { imageUrl: IMG });
    const searches = callsLeft.filter((u) => u.includes('search.json')).length;
    const accounts = callsLeft.filter((u) => u.includes('account.json')).length;
    check('cota 42: aparicao do Lens rotulada google_lens', (r1.json.dossier?.webAppearances || []).some((a: any) => a.source === 'google_lens' && a.url === 'https://noticia.exemplo.test/materia'));
    check('cache: segunda consulta da mesma imagem nao gasta busca', searches === 1, `buscas=${searches}`);
    check('cache: segunda consulta nao consulta a cota de novo', accounts === 1, `account=${accounts}`);
    check('cache: segunda consulta devolve a mesma aparicao', (r2.json.dossier?.webAppearances || []).some((a: any) => a.source === 'google_lens'));
    await srv1.close();
  }

  // Todo acesso externo passou pelo fetch injetado (que falha de proposito): nada saiu para a rede
  console.log(`  (tentativas de rede interceptadas pelo fetch do teste: ${networkCalls.length})`);
  console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
  process.exitCode = failed > 0 ? 1 : 0;
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
