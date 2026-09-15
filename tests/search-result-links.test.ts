/** Regras da importacao assistida (extension/searchResultLinks.js, openspec/changes/assisted-result-import). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const code = fs.readFileSync(path.resolve('extension/searchResultLinks.js'), 'utf8');
const sandbox: any = { URL };
sandbox.self = sandbox;
vm.runInNewContext(code, sandbox);
const R = sandbox.NexusSearchResults;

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

console.log('\n[search-result-links] detectResultPage');
const engineOf = (u: string) => R.detectResultPage(u)?.engine ?? null;
check('TinEye resultados', engineOf('https://tineye.com/search/abc123?sort=crawl_date') === 'tineye');
check('TinEye home nao e resultado', engineOf('https://tineye.com/') === null);
check('Google Lens (lens.google.com)', engineOf('https://lens.google.com/search?ep=gisbubu&hl=pt-BR') === 'google_lens');
check('Google Lens redirecionado para google.com/search?udm=26', engineOf('https://www.google.com/search?vsrid=abc&udm=26') === 'google_lens');
check('Busca comum do Google nao e resultado', engineOf('https://www.google.com/search?q=gatos') === null);
check('Yandex imageview', engineOf('https://yandex.com/images/search?rpt=imageview&url=x') === 'yandex');
check('Yandex busca por texto nao e resultado', engineOf('https://yandex.com/images/search?text=gatos') === null);
check('Bing visual', engineOf('https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:x') === 'bing');
check('Bing busca comum nao e resultado', engineOf('https://www.bing.com/search?q=gatos') === null);
check('Site qualquer nao e resultado', engineOf('https://exemplo.com/search?rpt=imageview') === null);
check('dominio falso parecido nao passa', engineOf('https://tineye.com.golpe.test/search/x') === null);
check('URL invalida', R.detectResultPage('nao e url') === null);

console.log('\n[search-result-links] filterResultLinks');
const links = R.filterResultLinks([
  'https://noticia.exemplo.com/materia#comentarios',
  'https://noticia.exemplo.com/materia',
  'https://tineye.com/search/abc?page=2',
  'https://www.google.com/url?q=https://blog.exemplo.org/post&sa=U',
  'https://accounts.google.com/login',
  'https://img.tineye.com/result/x.jpg',
  'javascript:void(0)',
  'mailto:a@b.c',
  'http://site-antigo.exemplo.net/foto',
  'https://www.bing.com/images/search?q=x',
  'nao-e-url',
]);
check('remove fragmento e duplicata', links.filter((l: string) => l.startsWith('https://noticia.exemplo.com/materia')).length === 1, JSON.stringify(links));
check('desembrulha redirecionador do Google', links.includes('https://blog.exemplo.org/post'));
check('exclui dominios do buscador e login', !links.some((l: string) => /tineye\.com|google\.com|bing\.com/.test(l)));
check('exclui javascript: e mailto:', !links.some((l: string) => /^(javascript|mailto):/.test(l)));
check('mantem http', links.includes('http://site-antigo.exemplo.net/foto'));
check('exatamente 3 links externos', links.length === 3, JSON.stringify(links));
const many = Array.from({ length: 50 }, (_, i) => `https://site${i}.exemplo.com/`);
check(`limite de ${R.MAX_LINKS} links`, R.filterResultLinks(many).length === 30);
check('entrada vazia ou invalida', R.filterResultLinks(undefined).length === 0 && R.filterResultLinks([null, 3]).length === 0);

console.log('\n[search-result-links] qualidade (teste real de 2026-09-15)');
const yandexReal = R.filterResultLinks([
  'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/NASA-Apollo8-Dec24-Earthrise.jpg/640px-NASA-Apollo8-Dec24-Earthrise.jpg',
  'https://hy.m.wikipedia.org/wiki/Apollo_8?utm_medium=organic&utm_source=yandexsmartcamera',
  'https://hy.m.wikipedia.org/wiki/Apollo_8?utm_medium=organic&utm_source=yandexsmartcamera',
  'https://incubator.m.wikimedia.org/wiki/Wy/id/Destinasi_lainnya?utm_medium=organic&utm_source=yandexsmartcamera',
  'https://www.wikiwand.com/en/articles/Spaceship_Earth?utm_medium=organic&utm_source=yandexsmartcamera',
  'https://upload.wikimedia.org/wikipedia/commons/7/75/Eco-friendly-wikipedia.PNG',
  'https://loja.exemplo.com/produto?id=7&gclid=abc&fbclid=def',
  'https://site.exemplo.com/foto.jpg?w=300',
]);
check('descarta arquivos de imagem (inclusive com query e maiusculas)', !yandexReal.some((l: string) => /\.(jpe?g|png)(\?|$)/i.test(l)), JSON.stringify(yandexReal));
check('remove utm_*', !yandexReal.some((l: string) => /utm_/.test(l)));
check('remove gclid/fbclid e mantem parametro real', yandexReal.includes('https://loja.exemplo.com/produto?id=7'), JSON.stringify(yandexReal));
check('duplicata sem utm vira uma so', yandexReal.filter((l: string) => l.startsWith('https://hy.m.wikipedia.org/wiki/Apollo_8')).length === 1);
check('4 paginas reais restantes', yandexReal.length === 4, JSON.stringify(yandexReal));
check('contêiner preferido do Yandex', R.containerSelectorFor('yandex') === '.CbirSitesList');
check('TinEye sem contêiner conhecido usa a pagina inteira', R.containerSelectorFor('tineye') === null);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
