/**
 * Testes de regressao da auditoria 2026-09-14:
 * - deteccao da Built-in AI atual (LanguageModel.availability) e legado (window.ai)
 * - selecao local/servidor e propagacao de erros reais (sem conteudo inventado)
 * - URL base do servidor dentro da extensao
 * - dossie de evidencias nao fabrica comentarios, sentimento, pHash ou paleta
 *
 * Execucao: npx tsx tests/ai-honesty.test.ts
 */

import {
  normalizeAvailability,
  createBrowserAIProvider,
  ChromeBuiltInAIProvider,
  RemoteFallbackProvider,
  AutoAIProvider,
  UnavailableProvider,
  getBuiltInAIGlobals,
  fallbackLanguageDetection,
} from '../src/services/ai/BrowserAIProvider';
import { getApiBase, apiUrl, LOCAL_SERVER_ORIGIN } from '../src/services/apiBase';
import {
  buildEvidenceDossier,
  queryWikipediaKnowledge,
  KnowledgeLookupError,
  keywordOverlapScore,
  parseDimensions,
  aspectRatioOf,
  buildReverseSearchLinks,
  extractCleanSearchKeywords,
  titleMatchesKeywords,
} from '../src/services/liveOsintHarvester';
import { findEvidenceIds } from '../src/components/dossier/DossierSidePanel';

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string) {
  if (condition) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}`);
    failed++;
  }
}

async function expectReject(fn: () => Promise<unknown>, match: RegExp, name: string) {
  try {
    await fn();
    assert(false, `${name} (nao lancou erro)`);
  } catch (err: any) {
    assert(match.test(String(err?.message || err)), `${name} -> "${String(err?.message || err).slice(0, 90)}"`);
  }
}

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mockLanguageModel(availability: string, reply = 'resposta local') {
  const calls: { createOptions?: any; promptOptions?: any; destroyed: boolean } = { destroyed: false };
  const LanguageModel = {
    availability: async () => availability,
    create: async (opts: any) => {
      calls.createOptions = opts;
      return {
        prompt: async (_text: string, options: any) => {
          calls.promptOptions = options;
          return reply;
        },
        destroy: () => {
          calls.destroyed = true;
        },
      };
    },
  };
  return { LanguageModel, calls };
}

async function run() {
  console.log('\n[1] normalizeAvailability (API atual e legada)');
  assert(normalizeAvailability('available') === 'available', "'available' -> available");
  assert(normalizeAvailability('readily') === 'available', "legado 'readily' -> available");
  assert(normalizeAvailability('after-download') === 'downloadable', "legado 'after-download' -> downloadable");
  assert(normalizeAvailability('downloading') === 'downloading', "'downloading' -> downloading");
  assert(normalizeAvailability('no') === 'unavailable', "legado 'no' -> unavailable");
  assert(normalizeAvailability(undefined) === 'unsupported', 'undefined -> unsupported');

  console.log('\n[2] Deteccao de globais');
  const { LanguageModel } = mockLanguageModel('available');
  assert(Boolean(getBuiltInAIGlobals({ LanguageModel }).LanguageModel), 'LanguageModel global detectado');
  assert(!getBuiltInAIGlobals({}).LanguageModel, 'escopo vazio nao inventa API');

  console.log('\n[3] ChromeBuiltInAIProvider com API atual');
  {
    const { LanguageModel: lm, calls } = mockLanguageModel('available', '{"ok":true}');
    const provider = new ChromeBuiltInAIProvider({ LanguageModel: lm });
    assert((await provider.getAvailability('prompt')) === 'available', 'availability() consultada');
    const schema = { type: 'object', properties: { ok: { type: 'boolean' } } };
    const result: any = await provider.prompt({ prompt: 'x', systemPrompt: 'sys' }, schema);
    assert(result?.ok === true, 'JSON com responseConstraint parseado');
    assert(calls.promptOptions?.responseConstraint === schema, 'schema enviado como responseConstraint no prompt()');
    assert(calls.promptOptions?.signal instanceof AbortSignal, 'AbortSignal repassado ao prompt()');
    assert(calls.createOptions?.initialPrompts?.[0]?.role === 'system', 'systemPrompt enviado via initialPrompts');
    assert(calls.destroyed, 'sessao destruida ao final');
  }
  {
    const legacy = { languageModel: { capabilities: async () => ({ available: 'after-download' }) } };
    const provider = new ChromeBuiltInAIProvider({ legacy });
    assert((await provider.getAvailability('prompt')) === 'downloadable', 'namespace legado window.ai ainda suportado');
  }

  console.log('\n[4] RemoteFallbackProvider: disponibilidade e erros reais');
  {
    const fetchNoKey = (async (url: string) => {
      if (String(url).endsWith('/api/health')) return jsonResponse(200, { aiEnabled: false });
      return jsonResponse(503, { success: false, code: 'AI_UNAVAILABLE', reason: 'GEMINI_API_KEY nao configurada' });
    }) as unknown as typeof fetch;
    const remote = new RemoteFallbackProvider('http://srv', fetchNoKey);
    assert((await remote.getAvailability()) === 'unavailable', "servidor sem chave -> 'unavailable' (antes: sempre 'available')");
    await expectReject(() => remote.summarize({ text: 'texto longo o suficiente para resumo' }), /AI_UNAVAILABLE/, '503 propagado com codigo');

    const fetchOffline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const offline = new RemoteFallbackProvider('http://srv', fetchOffline);
    assert((await offline.getAvailability()) === 'error', "servidor offline -> 'error'");
    await expectReject(() => offline.prompt({ prompt: 'x' }), /inacessivel/, 'erro de rede com mensagem explicita');

    const fetchOk = (async (url: string, init: any) => {
      if (String(url).endsWith('/api/health')) return jsonResponse(200, { aiEnabled: true });
      const body = JSON.parse(init.body);
      return jsonResponse(200, { success: true, text: `eco:${body.prompt}`, json: body.schema ? { a: 1 } : undefined, model: 'm' });
    }) as unknown as typeof fetch;
    const ok = new RemoteFallbackProvider('http://srv', fetchOk);
    assert((await ok.prompt<string>({ prompt: 'oi' })) === 'eco:oi', 'prompt() devolve string (antes: objeto JSON inteiro)');
    const structured: any = await ok.prompt({ prompt: 'oi' }, { type: 'object' });
    assert(structured?.a === 1, 'prompt() com schema devolve o JSON');
  }

  console.log('\n[5] AutoAIProvider: local primeiro, servidor como fallback');
  {
    const { LanguageModel: lm } = mockLanguageModel('available', 'local!');
    const remoteCalled = { v: false };
    const fakeRemote = new UnavailableProvider();
    (fakeRemote as any).getAvailability = async () => 'available';
    (fakeRemote as any).prompt = async () => {
      remoteCalled.v = true;
      return 'remoto!';
    };
    const auto = new AutoAIProvider(new ChromeBuiltInAIProvider({ LanguageModel: lm }), fakeRemote);
    assert((await auto.prompt<string>({ prompt: 'x' })) === 'local!' && !remoteCalled.v, 'usa IA local quando disponivel');

    const { LanguageModel: lmDown } = mockLanguageModel('downloadable');
    const auto2 = new AutoAIProvider(new ChromeBuiltInAIProvider({ LanguageModel: lmDown }), fakeRemote);
    assert((await auto2.prompt<string>({ prompt: 'x' })) === 'remoto!', 'cai para o servidor quando local nao esta pronta');

    const auto3 = new AutoAIProvider(new UnavailableProvider(), new UnavailableProvider());
    await expectReject(() => auto3.prompt({ prompt: 'x' }), /Nenhuma IA disponivel/, 'sem nenhuma IA: erro explicito');
  }

  console.log('\n[6] Fabrica respeita "somente local"');
  {
    const localOnly = createBrowserAIProvider('local-only', {});
    assert(localOnly.kind === 'unavailable', 'local-only sem Built-in AI nao usa servidor');
    const { LanguageModel: lm } = mockLanguageModel('available');
    assert(createBrowserAIProvider('local-only', { LanguageModel: lm }).kind !== 'remote-fallback', 'local-only com Built-in AI usa provedor local');
    assert(createBrowserAIProvider('auto', {}).kind === 'auto', 'auto combina local + servidor');
    assert(createBrowserAIProvider('auto', undefined).kind === 'unavailable', 'fora do navegador: indisponivel');
  }

  console.log('\n[7] Deteccao de idioma heuristica nao finge alta confianca');
  const heur = fallbackLanguageDetection('xyz 123');
  assert(heur.detectedLanguage === 'und' && heur.confidence === 0, 'texto sem sinais -> und/0 (antes: pt/0.5)');
  assert(fallbackLanguageDetection('the cat and the dog that was here').method === 'heuristic', 'metodo marcado como heuristic');

  console.log('\n[8] URL base do servidor');
  assert(getApiBase({ protocol: 'chrome-extension:', origin: 'chrome-extension://abc' }) === LOCAL_SERVER_ORIGIN, 'extensao -> http://localhost:3008');
  assert(getApiBase({ protocol: 'http:', origin: 'http://localhost:3008' }) === '', 'web app -> caminho relativo');
  assert(apiUrl('/api/health', { protocol: 'chrome-extension:' }) === 'http://localhost:3008/api/health', 'apiUrl absoluta na extensao');

  console.log('\n[9] Dossie de evidencias sem dados fabricados');
  {
    const dossier = buildEvidenceDossier(
      { imageUrl: 'https://cdn.example.com/foto.jpg', title: 'Foto qualquer', dimensions: '1920x1080px' },
      { wiki: null, keywords: 'Foto qualquer' }
    );
    const serialized = JSON.stringify(dossier);
    assert(!serialized.includes('e3a89f41b2c58971'), 'sem pHash fixo');
    assert(!serialized.includes('#0ea5e9'), 'sem paleta fixa');
    assert(dossier.curatedComments.length === 0, 'sem comentarios quando nada foi coletado (antes: 2-3 inventados)');
    assert(dossier.publicSentimentSummary === undefined, 'sem sintese de sentimento sem IA');
    assert(dossier.audienceProfiles === undefined, 'sem perfis de publico inventados');
    assert(dossier.aiUsed === false, 'aiUsed=false declarado');
    const fields = dossier.unavailable.map((u: any) => u.field);
    assert(['phash', 'comments', 'sentiment', 'knowledge', 'sha256'].every((f) => fields.includes(f)), 'limitacoes listadas com motivo');
    assert(dossier.forensicMetadata.aspectRatio === '16:9', 'proporcao calculada das dimensoes reais');
    assert(dossier.provenanceTimeline.length === 0, 'sem linha do tempo sem fonte');
  }
  {
    const dossier = buildEvidenceDossier(
      {
        imageUrl: 'data:image/png;base64,AAAA',
        title: 'Mascote do clube',
        postUrl: 'https://www.reddit.com/r/x/comments/1',
        contextualData: {
          author: { name: 'autor_real' },
          commentsSample: [
            { author: 'u1', text: 'Que mascote do clube incrivel, lembro dos anos 90' },
            { author: 'bot', text: 'subscribe to my newsletter now' },
          ],
        },
        imageSha256: 'a'.repeat(64),
      },
      {
        wiki: { entityName: 'Mascote', description: 'personagem', extract: 'Um mascote e...', url: 'https://pt.wikipedia.org/wiki/Mascote', language: 'pt' },
        keywords: 'Mascote do clube',
      }
    );
    assert(dossier.curatedComments.length === 1 && dossier.curatedComments[0].author === 'u1', 'somente comentario real e nao-ruido');
    assert(typeof dossier.curatedComments[0].relevanceScore === 'number', 'relevancia calculada por sobreposicao de termos');
    assert(dossier.provenanceTimeline.some((t: any) => t.origin === 'page-context') && dossier.provenanceTimeline.some((t: any) => t.origin === 'wikipedia'), 'linha do tempo so com eventos de fonte real');
    assert(dossier.directSearchLinks === undefined, 'sem links de busca reversa para data: URL');
    assert(/nao confirmado visualmente/.test(dossier.entityBasis), 'entidade da Wikipedia rotulada como nao confirmada');
  }

  console.log('\n[10] Wikipedia: "sem resultado" vs "inacessivel"');
  {
    const offlineFetch = (async () => {
      throw new TypeError('getaddrinfo ENOTFOUND');
    }) as unknown as typeof fetch;
    try {
      await queryWikipediaKnowledge('qualquer', offlineFetch);
      assert(false, 'rede fora deveria lancar erro');
    } catch (err) {
      assert(err instanceof KnowledgeLookupError, 'rede fora -> KnowledgeLookupError (antes: null = "nao encontrado")');
    }
    const emptyFetch = (async () => jsonResponse(200, { query: { search: [] } })) as unknown as typeof fetch;
    assert((await queryWikipediaKnowledge('zzzz', emptyFetch)) === null, 'busca sem correspondencia -> null');
  }

  console.log('\n[11] Utilitarios deterministicos');
  assert(keywordOverlapScore('mascote clube', ['mascote', 'clube', 'anos']) === 67, 'sobreposicao 2/3 = 67%');
  assert(keywordOverlapScore('x', []) === undefined, 'sem termos de contexto -> undefined');
  assert(parseDimensions('1080x1920px')?.height === 1920, 'parseDimensions');
  assert(aspectRatioOf(1080, 1920) === '9:16', 'aspectRatioOf 9:16');
  assert(buildReverseSearchLinks('blob:abc') === undefined, 'blob: sem links de busca');

  console.log('\n[12] Afirmacoes ligadas a evidencias literais');
  const evidence = [
    { id: 'ev1', sourceId: 's', quote: 'A Biblioteca Nacional foi fundada em 1810 no Rio de Janeiro.', evidenceType: 'quote' as const, capturedAt: '' },
    { id: 'ev2', sourceId: 's', quote: 'Outro paragrafo.', evidenceType: 'quote' as const, capturedAt: '' },
  ];
  assert(findEvidenceIds('fundada em 1810 no Rio', evidence).join() === 'ev1', 'trecho existente -> evidencia ligada');
  assert(findEvidenceIds('fundada em 1900 em Sao Paulo', evidence).length === 0, 'trecho inexistente -> nenhuma evidencia (fica unverified)');
  assert(findEvidenceIds('curto', evidence).length === 0, 'trecho curto demais nao casa por acaso');

  console.log('\n[13] Termos de busca sem nome do site (regressao E2E: imagem da Wikipedia virava entidade "Wikipedia")');
  assert(
    extractCleanSearchKeywords('Biblioteca Nacional do Brasil – Wikipédia, a enciclopédia livre') === 'Biblioteca Nacional do Brasil',
    'remove "– Wikipédia, a enciclopédia livre"'
  );
  assert(extractCleanSearchKeywords('Me at the zoo - YouTube') === 'Me at the zoo', 'remove "- YouTube"');
  assert(extractCleanSearchKeywords('Receita de bolo | Pinterest') === 'Receita de bolo', 'remove "| Pinterest"');
  assert(
    extractCleanSearchKeywords('', 'https://upload.wikimedia.org/x/330px-Biblioteca_nacional_rio_janeiro.jpg') === 'Biblioteca nacional rio janeiro',
    'nome de arquivo da Wikimedia sem prefixo "330px-"'
  );
  {
    const kw = extractCleanSearchKeywords('', 'https://i.pinimg.com/474x/f4/3f/d3/f43fd3ec3c541c4a8f8fba8aa7f7aebd.jpg', 'pinterest.com');
    assert(!kw.includes('f43fd3') && kw === 'pinterest com', `nome de arquivo hash nao vira termo de busca (obtido: "${kw}")`);
  }
  assert(extractCleanSearchKeywords('Explore o melhor do Pinterest') === 'Explore o melhor do Pinterest', 'nome do site no meio do titulo e mantido');

  console.log('\n[14] Artigo da Wikipedia precisa corresponder aos termos (regressao E2E: paisagem -> "Lista de nao teistas")');
  assert(!titleMatchesKeywords('Lista de não teístas', 'EarthPorn'), 'artigo sem relacao e rejeitado');
  assert(titleMatchesKeywords('Biblioteca Nacional do Brasil', 'Biblioteca Nacional do Brasil'), 'titulo identico aceito');
  assert(titleMatchesKeywords('Me at the zoo', 'Me at the zoo'), 'titulo curto aceito');
  assert(titleMatchesKeywords('NASA', 'NASA'), 'sigla aceita');
  assert(titleMatchesKeywords('Equilibrium (álbum)', 'Anitta Equilibrium capa'), 'parenteses ignorados na comparacao');
  {
    let summaryCalls = 0;
    const unrelatedFetch = (async (url: string) => {
      if (String(url).includes('/w/api.php')) {
        return jsonResponse(200, { query: { search: [{ title: 'Lista de não teístas' }, { title: 'Ateísmo' }] } });
      }
      summaryCalls++;
      return jsonResponse(200, { title: 'Lista de não teístas', extract: 'x', description: 'y' });
    }) as unknown as typeof fetch;
    const strict = await queryWikipediaKnowledge('EarthPorn paisagem montanha', unrelatedFetch, { requireTitleMatch: true });
    assert(strict === null && summaryCalls === 0, 'dossie automatico: nenhum artigo correspondente -> null');
    const loose = await queryWikipediaKnowledge('EarthPorn paisagem montanha', unrelatedFetch);
    assert(loose?.entityName === 'Lista de não teístas', 'consulta manual continua devolvendo o primeiro resultado');
    assert(loose?.titleMatch === false, 'consulta manual sinaliza que o titulo do artigo nao corresponde a consulta (B5)');
    const limitedFetch = (async () => jsonResponse(429, {})) as unknown as typeof fetch;
    let limitedMessage = '';
    try {
      await queryWikipediaKnowledge('Brasil', limitedFetch);
    } catch (err: any) {
      limitedMessage = String(err?.message || err);
    }
    assert(/429/.test(limitedMessage), 'HTTP 429 reportado como limite de taxa, nao como "nenhum artigo" (B9)');
  }
  {
    const d = buildEvidenceDossier(
      { imageUrl: 'https://i.ytimg.com/vi/abc/hqdefault.jpg', title: 'Me at the zoo - YouTube', titleIsPageTitle: true },
      { wiki: null, keywords: 'Me at the zoo' }
    );
    assert(/titulo da PAGINA/.test(d.entityBasis), 'imagem sem alt: dossie avisa que o termo veio do titulo da pagina');
  }

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
