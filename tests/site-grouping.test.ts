/** Site, diversificacao e agrupamento de aparicoes (openspec/changes/appearance-diversity-grouping). */
import {
  siteKeyOf,
  isWikimediaFamily,
  wikimediaLanguageOf,
  diversifyBySite,
  groupAppearancesBySite,
  countDistinctSites,
} from '../src/services/dossier/siteGrouping';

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

console.log('\n[site-grouping] siteKeyOf');
check('pt.wikipedia.org -> wikipedia.org', siteKeyOf('https://pt.wikipedia.org/wiki/A') === 'wikipedia.org');
check('en.m.wikipedia.org -> wikipedia.org', siteKeyOf('https://en.m.wikipedia.org/wiki/B') === 'wikipedia.org');
check('www.alamy.com -> alamy.com', siteKeyOf('https://www.alamy.com/x') === 'alamy.com');
check('blog.exemplo.com.br -> exemplo.com.br', siteKeyOf('https://blog.exemplo.com.br/post') === 'exemplo.com.br');
check('exemplo.com.br -> exemplo.com.br', siteKeyOf('https://exemplo.com.br/') === 'exemplo.com.br');
check('news.bbc.co.uk -> bbc.co.uk', siteKeyOf('https://news.bbc.co.uk/a') === 'bbc.co.uk');
check('www.mesic.estranky.cz -> estranky.cz', siteKeyOf('http://www.mesic.estranky.cz/clanky/1') === 'estranky.cz');
check('IP mantido', siteKeyOf('http://192.168.0.10/x') === '192.168.0.10');
// Plataformas de hospedagem: cada subdominio e um site (teste real: dois blogs diferentes no blogspot)
check('attivissimo.blogspot.com e um site proprio', siteKeyOf('https://attivissimo.blogspot.com/2018/') === 'attivissimo.blogspot.com');
check('dois blogs do blogspot sao sites diferentes', siteKeyOf('https://apollo8timeline.blogspot.com/2018/09/x.html') !== siteKeyOf('https://attivissimo.blogspot.com/2018/'));
check('www.fulano.github.io -> fulano.github.io', siteKeyOf('https://www.fulano.github.io/p') === 'fulano.github.io');
check('blogspot.com sem subdominio continua blogspot.com', siteKeyOf('https://www.blogspot.com/') === 'blogspot.com');
check('URL invalida -> vazio', siteKeyOf('nao e url') === '');

console.log('\n[site-grouping] familia Wikimedia');
check('wikipedia.org e familia', isWikimediaFamily('wikipedia.org'));
check('wikimedia.org e familia', isWikimediaFamily('wikimedia.org'));
check('wikiwand.com NAO e familia (espelho de terceiro)', !isWikimediaFamily('wikiwand.com'));
check('idioma pt de pt.m.wikipedia.org', wikimediaLanguageOf('https://pt.m.wikipedia.org/wiki/A') === 'pt');
check('commons nao e idioma', wikimediaLanguageOf('https://commons.wikimedia.org/wiki/File:X') === undefined);

console.log('\n[site-grouping] diversifyBySite');
const same = Array.from({ length: 20 }, (_, i) => ({ url: `https://pt${i}.wikipedia.org/wiki/${i}` }));
const others = ['https://alamy.com/a', 'https://shutterstock.com/b', 'https://blog.exemplo.com.br/c', 'https://nasa.gov/d', 'https://bbc.co.uk/e'].map((url) => ({ url }));
const picked = diversifyBySite([...same, ...others], (x) => x.url, 15);
check('limite respeitado', picked.length === 15, String(picked.length));
check('os 5 sites diferentes entram no limite de 15', others.every((o) => picked.includes(o)), JSON.stringify(picked.map((p) => p.url)));
check('ordem dentro do site preservada', picked.filter((p) => p.url.includes('wikipedia')).map((p) => p.url)[1] === 'https://pt1.wikipedia.org/wiki/1');
check('sem limite devolve todos', diversifyBySite([...same, ...others], (x) => x.url).length === 25);
check('primeira rodada alterna sites', diversifyBySite([...same, ...others], (x) => x.url, 6).map((p) => siteKeyOf(p.url)).join(',') === 'wikipedia.org,alamy.com,shutterstock.com,exemplo.com.br,nasa.gov,bbc.co.uk');

console.log('\n[site-grouping] groupAppearancesBySite');
const apps = [
  { url: 'https://alamy.com/1' },
  { url: 'https://pt.wikipedia.org/wiki/A' },
  { url: 'https://en.wikipedia.org/wiki/A' },
  { url: 'https://alamy.com/2' },
  { url: 'https://pt.m.wikipedia.org/wiki/B' },
  { url: 'https://attivissimo.blogspot.com/2018/' },
];
const groups = groupAppearancesBySite(apps, (x) => x.url);
check('3 grupos', groups.length === 3, JSON.stringify(groups.map((g) => g.siteKey)));
check('ordem dos grupos = ordem do primeiro item', groups.map((g) => g.siteKey).join(',') === 'alamy.com,wikipedia.org,attivissimo.blogspot.com', JSON.stringify(groups.map((g) => g.siteKey)));
check('alamy.com com 2 paginas', groups[0].items.length === 2);
check('wikipedia.org: 3 paginas, 2 idiomas, familia', groups[1].items.length === 3 && groups[1].languages === 2 && groups[1].isWikimedia);
check('site comum sem contagem de idiomas', groups[0].languages === 0 && !groups[0].isWikimedia);
check('countDistinctSites', countDistinctSites(apps.map((a) => a.url)) === 3);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
