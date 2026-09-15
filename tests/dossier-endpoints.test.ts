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

  const start = async (resolveAi: any) => {
    const app = createApp({ fetchFn: offlineFetch, wikiFetch: offlineFetch, resolveAi, env: {} });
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

  const noAi = () => ({ ai: null, keySource: null });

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
    const throwingAi = () => ({
      ai: { models: { generateContent: async () => { throw new Error('quota exceeded 429'); } } },
      keySource: 'env',
    });
    const { server, post } = await start(throwingAi);
    const gen = await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel de teste' });
    const timeline = gen.json.provenanceTimeline || [];
    check('erro do modelo: aiError informado', typeof gen.json.aiError === 'string' && /Cota|quota/i.test(gen.json.aiError), gen.json.aiError);
    check('erro do modelo: nenhum item ai-inference', !timeline.some((t: any) => t.origin === 'ai-inference'));
    check('erro do modelo: dossierV2 registra limitacao ai', (gen.json.dossierV2?.unverifiedOrUnavailable || []).some((u: any) => u.field === 'ai'));
    await server.close();
  }
  {
    const jsonAi = () => ({
      ai: {
        models: {
          generateContent: async () => ({
            text: JSON.stringify({
              entityName: 'Pixel',
              entityConfidence: 'baixa',
              contextSummary: 'Imagem de um pixel.',
              provenanceTimeline: [{ period: '2020', event: 'Evento sugerido', description: 'x', sourceType: 'original' }],
            }),
            usageMetadata: { totalTokenCount: 10 },
          }),
        },
      },
      keySource: 'env',
    });
    const { server, post } = await start(jsonAi);
    const gen = await post('/api/dossier/generate', { imageUrl: DATA_URL, title: 'Pixel de teste' });
    const aiItems = (gen.json.provenanceTimeline || []).filter((t: any) => t.origin === 'ai-inference');
    check('modelo respondeu: aiUsed true', gen.json.aiUsed === true);
    check('modelo respondeu: itens do modelo rotulados ai-inference', aiItems.length === 1, JSON.stringify(gen.json.provenanceTimeline));
    check('modelo respondeu: entidade marcada como inferida', /Inferido/.test(gen.json.entityBasis || ''), gen.json.entityBasis);
    check('modelo respondeu: dossierV2 sem limitacao ai', !(gen.json.dossierV2?.unverifiedOrUnavailable || []).some((u: any) => u.field === 'ai'));
    await server.close();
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
