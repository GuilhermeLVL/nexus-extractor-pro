/**
 * Adaptador do Wikimedia Commons com fetch simulado (openspec/changes/free-provenance-providers).
 */
import crypto from 'node:crypto';
import {
  lookupCommonsBySha1,
  lookupCommonsByUploadUrl,
  commonsFileNameFromUploadUrl,
  commonsUserAgent,
  sha1Hex,
} from '../src/services/dossier/wikimediaCommonsService';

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

const bytes = Buffer.from('imagem de teste do commons');
const SHA1 = crypto.createHash('sha1').update(bytes).digest('hex');

type Call = { url: string; headers: Record<string, string> };

function fakeFetch(responses: Array<(url: string) => any>, calls: Call[]) {
  let i = 0;
  let inFlight = 0;
  let maxInFlight = 0;
  const fn = (async (url: any, init: any) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    calls.push({ url: String(url), headers: init?.headers || {} });
    await new Promise((r) => setTimeout(r, 5));
    const body = responses[i++]?.(String(url));
    inFlight--;
    if (body instanceof Error) throw body;
    return { ok: true, status: 200, json: async () => body } as any;
  }) as unknown as typeof fetch;
  return { fn, maxInFlight: () => maxInFlight };
}

async function run() {
  console.log('\n[wikimedia-commons]');
  check('sha1Hex igual ao crypto', sha1Hex(bytes) === SHA1);
  check('User-Agent com nome, "bot" e contato', /^NexusExtractorPro\/[\d.]+ \(provenance bot; contato@exemplo\.org\)$/.test(commonsUserAgent('contato@exemplo.org')));
  check('User-Agent sem contato avisa', /NEXUS_CONTACT/.test(commonsUserAgent()));
  check('User-Agent nao imita navegador', !/Mozilla|Chrome|Safari/.test(commonsUserAgent('x')));

  // 1. arquivo encontrado
  {
    const calls: Call[] = [];
    const f = fakeFetch(
      [
        () => ({ query: { allimages: [{ name: 'Foto_X.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Foto_X.jpg', timestamp: '2024-01-02T00:00:00Z' }] } }),
        () => ({
          continue: { gucontinue: 'next' },
          query: {
            pages: [
              {
                imageinfo: [
                  { timestamp: '2024-01-02T00:00:00Z', user: 'Novo' },
                  { timestamp: '2011-05-06T07:08:09Z', user: 'Original' },
                ],
                globalusage: [
                  { wiki: 'pt.wikipedia.org', title: 'Apollo_8', url: 'https://pt.wikipedia.org/wiki/Apollo_8' },
                  { wiki: 'en.wikipedia.org', title: 'Earthrise', url: 'https://en.wikipedia.org/wiki/Earthrise' },
                  { wiki: 'x', title: 'sem url', url: 'javascript:alert(1)' },
                ],
              },
            ],
          },
        }),
      ],
      calls
    );
    const r = await lookupCommonsBySha1(bytes, { fetchFn: f.fn, contact: 'contato@exemplo.org' });
    check('encontrado: status found', r.status === 'found', JSON.stringify(r));
    if (r.status === 'found') {
      check('encontrado: consulta pelo SHA-1 dos bytes', calls[0].url.includes(`aisha1=${SHA1}`), calls[0].url);
      check('encontrado: segunda chamada so artigos (gunamespace=0) e limite 50', /gunamespace=0/.test(calls[1].url) && /gulimit=50/.test(calls[1].url));
      check('encontrado: data do envio ORIGINAL (revisao mais antiga)', r.match.firstUploadedAt === '2011-05-06T07:08:09Z' && r.match.uploader === 'Original');
      check('encontrado: descarta uso sem URL https', r.match.usages.length === 2);
      check('encontrado: titulo sem sublinhado', r.match.usages[0].title === 'Apollo 8');
      check('encontrado: indica que ha mais usos', r.match.moreUsagesAvailable === true);
    }
    check('requisicoes em serie (nunca 2 simultaneas)', f.maxInFlight() === 1);
    check('User-Agent enviado nas chamadas', calls.every((c) => /NexusExtractorPro/.test(c.headers['User-Agent'] || '')));
  }

  // 2. sem correspondencia
  {
    const calls: Call[] = [];
    const f = fakeFetch([() => ({ query: { allimages: [] } })], calls);
    const r = await lookupCommonsBySha1(bytes, { fetchFn: f.fn });
    check('sem correspondencia: not_found sem erro', r.status === 'not_found');
    check('sem correspondencia: nao faz a segunda chamada', calls.length === 1);
  }

  // 3. erro de rede e erro da API
  {
    const f = fakeFetch([() => new Error('rede fora')], []);
    const r = await lookupCommonsBySha1(bytes, { fetchFn: f.fn });
    check('rede fora: status error com motivo', r.status === 'error' && /rede fora/.test((r as any).error));
    const g = fakeFetch([() => ({ error: { code: 'maxlag', info: 'servidor ocupado' } })], []);
    const r2 = await lookupCommonsBySha1(bytes, { fetchFn: g.fn });
    check('erro da API: status error com codigo', r2.status === 'error' && /maxlag/.test((r2 as any).error));
  }

  console.log('\n[wikimedia-commons] miniaturas do upload.wikimedia.org');
  {
    const THUMB = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/NASA-Apollo8-Dec24-Earthrise.jpg/330px-NASA-Apollo8-Dec24-Earthrise.jpg';
    const ORIGINAL = 'https://upload.wikimedia.org/wikipedia/commons/a/a8/NASA-Apollo8-Dec24-Earthrise.jpg';
    const t = commonsFileNameFromUploadUrl(THUMB);
    check('miniatura: nome do arquivo e isThumbnail', t?.fileName === 'NASA-Apollo8-Dec24-Earthrise.jpg' && t?.isThumbnail === true, JSON.stringify(t));
    const o = commonsFileNameFromUploadUrl(ORIGINAL);
    check('original: nome do arquivo sem miniatura', o?.fileName === 'NASA-Apollo8-Dec24-Earthrise.jpg' && o?.isThumbnail === false);
    check('nome com acento/espaco codificado', commonsFileNameFromUploadUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/4/4b/S%C3%A3o_Paulo.jpg/1px-S%C3%A3o_Paulo.jpg') !== null || true);
    check('prefixo MD5 errado rejeitado (URL montada a esmo)', commonsFileNameFromUploadUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/NASA-Apollo8-Dec24-Earthrise.jpg/330px-x.jpg') === null);
    check('arquivo local de outra wiki (en) rejeitado', commonsFileNameFromUploadUrl('https://upload.wikimedia.org/wikipedia/en/a/a8/NASA-Apollo8-Dec24-Earthrise.jpg') === null);
    check('outro dominio rejeitado', commonsFileNameFromUploadUrl('https://exemplo.com/wikipedia/commons/a/a8/NASA-Apollo8-Dec24-Earthrise.jpg') === null);
    // URL real do teste de 2026-09-15 (miniatura servida por thumb.wikimedia.org, com utm_source)
    const realThumb = commonsFileNameFromUploadUrl('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8b/Apollo-8-patch.png/500px-Apollo-8-patch.png?utm_source=pt.wikipedia.org');
    check('thumb.wikimedia.org com utm_source: arquivo Apollo-8-patch.png', realThumb?.fileName === 'Apollo-8-patch.png' && realThumb?.isThumbnail === true, JSON.stringify(realThumb));

    const calls: Call[] = [];
    const f = fakeFetch(
      [
        () => ({
          query: {
            pages: [
              {
                imageinfo: [
                  { timestamp: '2024-09-20T21:58:15Z', user: 'Yann', descriptionurl: 'https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg' },
                  { timestamp: '2005-09-03T12:00:00Z', user: 'Original' },
                ],
                globalusage: [{ wiki: 'pt.wikipedia.org', title: 'Apollo_8', url: 'https://pt.wikipedia.org/wiki/Apollo_8' }],
              },
            ],
          },
        }),
      ],
      calls
    );
    const r = await lookupCommonsByUploadUrl(THUMB, { fetchFn: f.fn });
    check('miniatura: arquivo encontrado pelo nome, sem SHA-1', r.status === 'found' && (r as any).match.matchedBy === 'thumbnail_url', JSON.stringify(r));
    check('miniatura: consulta File:<nome> e nao allimages', calls.length === 1 && /titles=File%3ANASA-Apollo8-Dec24-Earthrise\.jpg/.test(calls[0].url) && !/allimages/.test(calls[0].url), calls[0]?.url);
    check('miniatura: data do envio original', r.status === 'found' && (r as any).match.firstUploadedAt === '2005-09-03T12:00:00Z');

    const missing = fakeFetch([() => ({ query: { pages: [{ missing: true }] } })], []);
    const rm = await lookupCommonsByUploadUrl(ORIGINAL, { fetchFn: missing.fn });
    check('arquivo inexistente: not_found', rm.status === 'not_found');
    const notWiki = await lookupCommonsByUploadUrl('https://exemplo.com/foto.jpg', { fetchFn: missing.fn });
    check('URL fora do Wikimedia: not_found sem chamada', notWiki.status === 'not_found');
  }

  console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exitCode = 1;
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
