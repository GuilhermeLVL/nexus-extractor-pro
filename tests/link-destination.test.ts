/** Para onde cada midia leva e agrupamento por destino (src/utils/linkDestination.ts). */
import {
  trackingParamsOf,
  destinationOf,
  groupMediaByDestination,
  countDestinationGroups,
} from '../src/utils/linkDestination';
import type { MediaItem, MediaLink } from '../src/types';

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

/** Midia minima; `self` e o link que envolve a propria midia. */
function media(id: number, self: string | null, sourceUrl = 'https://blog.exemplo.com.br/post', extra: MediaLink[] = []): MediaItem {
  const links: MediaLink[] = [...(self ? [{ url: self, label: 'x', kind: 'self' as const }] : []), ...extra];
  return {
    id,
    src: `https://cdn.exemplo.com/${id}.jpg`,
    type: 'img',
    sourceUrl,
    contextualData: links.length ? { links } : undefined,
  };
}

console.log('\n[link-destination] trackingParamsOf');
check('utm_* e rastreamento', trackingParamsOf('https://loja.com/p?utm_source=ig&utm_medium=post').join(',') === 'utm_source,utm_medium');
check('fbclid e gclid', trackingParamsOf('https://site.com/?fbclid=1&gclid=2').join(',') === 'fbclid,gclid');
check('tag na Amazon e rastreamento', trackingParamsOf('https://www.amazon.com.br/dp/B0?tag=loja-20').join(',') === 'tag');
check('tag fora da Amazon NAO e rastreamento', trackingParamsOf('https://blog.com/?tag=receitas').length === 0);
check('ref fora da Amazon NAO e rastreamento', trackingParamsOf('https://site.com/?ref=menu').length === 0);
check('parametro comum ignorado', trackingParamsOf('https://www.youtube.com/watch?v=abc').length === 0);
check('URL invalida -> vazio', trackingParamsOf('nao e url').length === 0);

console.log('\n[link-destination] destinationOf');
check('sem link -> sem destino', destinationOf(media(1, null)).kind === 'none');
check('so perfil/publicacao nao e destino', destinationOf(media(2, null, undefined, [{ url: 'https://x.com/fulano', label: 'F', kind: 'profile' }])).kind === 'none');
const yt = destinationOf(media(3, 'https://m.youtube.com/watch?v=abc'));
check('m.youtube.com -> youtube.com externo', yt.kind === 'external' && yt.site === 'youtube.com', JSON.stringify(yt));
check('youtu.be -> youtube.com', destinationOf(media(4, 'https://youtu.be/abc')).site === 'youtube.com');
check('link para o proprio site e interno', destinationOf(media(5, 'https://www.exemplo.com.br/outra')).kind === 'internal');
check('subdominio do mesmo site continua interno', destinationOf(media(6, 'https://loja.exemplo.com.br/x')).kind === 'internal');
const curto = destinationOf(media(7, 'https://bit.ly/abc123'));
check('bit.ly e encurtado', curto.kind === 'shortener' && curto.site === 'bit.ly', JSON.stringify(curto));
check('amzn.to e encurtado', destinationOf(media(8, 'https://amzn.to/xyz')).kind === 'shortener');
check('rastreamento no destino e informado', destinationOf(media(9, 'https://loja.com/p?utm_source=x')).trackingParams.join() === 'utm_source');

console.log('\n[link-destination] groupMediaByDestination');
const lista: MediaItem[] = [
  media(10, null),
  media(11, 'https://www.youtube.com/watch?v=a'),
  media(12, 'https://www.exemplo.com.br/interna'),
  media(13, 'https://loja.com/p?utm_source=ig'),
  media(14, 'https://youtu.be/b'),
  media(15, 'https://bit.ly/x'),
  media(16, 'https://loja.com/q'),
  media(17, 'https://t.co/y'),
];
const grupos = groupMediaByDestination(lista);
check('ordem: externos, encurtados, internos, sem destino', grupos.map((g) => g.key).join(',') === 'site:youtube.com,site:loja.com,shortener,internal,none', grupos.map((g) => g.key).join(','));
check('youtube junta www e youtu.be', grupos[0].items.map((i) => i.id).join() === '11,14');
check('encurtadores num grupo so', grupos.find((g) => g.kind === 'shortener')?.items.length === 2);
check('conta rastreamento por grupo', grupos.find((g) => g.site === 'loja.com')?.trackedCount === 1);
check('nenhuma midia se perde', grupos.reduce((n, g) => n + g.items.length, 0) === lista.length);
check('grupos com destino (sem contar "sem destino")', countDestinationGroups(grupos) === 4, String(countDestinationGroups(grupos)));
check('lista sem links -> 0 destinos', countDestinationGroups(groupMediaByDestination([media(20, null), media(21, null)])) === 0);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
