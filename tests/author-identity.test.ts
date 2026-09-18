/** Identidade de autor e agrupamento de midias pela mesma fonte (src/utils/authorIdentity.ts). */
import {
  normalizeProfileUrl,
  normalizeHandle,
  isPlausibleAuthorName,
  authorKeyOf,
  groupMediaByAuthor,
  countAuthors,
} from '../src/utils/authorIdentity';
import type { MediaItem } from '../src/types';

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

/** Midia minima com autor, para os testes de chave e agrupamento. */
function media(
  id: number,
  author: { name?: string; handle?: string; avatar?: string; profileUrl?: string } | null,
  sourceUrl = 'https://x.com/inicio'
): MediaItem {
  return {
    id,
    src: `https://cdn.exemplo.com/${id}.jpg`,
    type: 'img',
    sourceUrl,
    sourceDomain: (() => {
      try {
        return new URL(sourceUrl).hostname;
      } catch {
        return '';
      }
    })(),
    contextualData: author ? { author: { name: author.name ?? '', handle: author.handle, avatar: author.avatar, profileUrl: author.profileUrl } } : undefined,
  };
}

console.log('\n[author-identity] normalizeProfileUrl');
check('twitter.com e x.com sao o mesmo autor', normalizeProfileUrl('https://twitter.com/Fulano') === normalizeProfileUrl('https://x.com/fulano'), `${normalizeProfileUrl('https://twitter.com/Fulano')} vs ${normalizeProfileUrl('https://x.com/fulano')}`);
check('twitter.com/Fulano -> x.com/fulano', normalizeProfileUrl('https://twitter.com/Fulano') === 'x.com/fulano', normalizeProfileUrl('https://twitter.com/Fulano'));
check('permalink recortado ate o perfil', normalizeProfileUrl('https://x.com/fulano/status/123?s=20') === 'x.com/fulano');
check('barra final irrelevante', normalizeProfileUrl('https://x.com/fulano/') === 'x.com/fulano');
check('reddit /u/ e /user/ sao a mesma pessoa', normalizeProfileUrl('https://reddit.com/u/fulano') === normalizeProfileUrl('https://reddit.com/user/fulano'), `${normalizeProfileUrl('https://reddit.com/u/fulano')} vs ${normalizeProfileUrl('https://reddit.com/user/fulano')}`);
check('reddit /user/fulano/posts recortado', normalizeProfileUrl('https://www.reddit.com/user/fulano/posts/') === 'reddit.com/user/fulano', normalizeProfileUrl('https://www.reddit.com/user/fulano/posts/'));
check('youtube @canal/videos -> @canal', normalizeProfileUrl('https://www.youtube.com/@canal/videos') === 'youtube.com/@canal', normalizeProfileUrl('https://www.youtube.com/@canal/videos'));
check('youtube /channel/UC123 preservado', normalizeProfileUrl('https://youtube.com/channel/UC123/about') === 'youtube.com/channel/uc123', normalizeProfileUrl('https://youtube.com/channel/UC123/about'));
check('linkedin /in/fulano', normalizeProfileUrl('https://www.linkedin.com/in/fulano/') === 'linkedin.com/in/fulano');
check('link para a home nao identifica autor', normalizeProfileUrl('https://exemplo.com/') === '');
check('secao do site nao e perfil', normalizeProfileUrl('https://x.com/explore') === '');
check('javascript: descartado', normalizeProfileUrl('javascript:void(0)') === '');
check('URL invalida descartada', normalizeProfileUrl('nao e url') === '');
check('vazio descartado', normalizeProfileUrl(undefined) === '');

console.log('\n[author-identity] normalizeHandle');
check('tira arroba e caixa', normalizeHandle('@Fulano') === 'fulano');
check('tira espacos', normalizeHandle('  @ Fulano ') === 'fulano');
check('vazio', normalizeHandle(undefined) === '');

console.log('\n[author-identity] authorKeyOf');
check('sem autor -> vazio', authorKeyOf(media(1, null)) === '');
check('autor so com nome vazio -> vazio', authorKeyOf(media(2, { name: '' })) === '');
check('perfil vence handle', authorKeyOf(media(3, { name: 'Fulano', handle: '@outro', profileUrl: 'https://x.com/fulano' })) === 'p:x.com/fulano');
check(
  'mesmo perfil por dominios diferentes gera a mesma chave',
  authorKeyOf(media(4, { name: 'F', profileUrl: 'https://twitter.com/fulano' })) === authorKeyOf(media(5, { name: 'F', profileUrl: 'https://x.com/Fulano/' }))
);
check('handle vence nome', authorKeyOf(media(6, { name: 'Fulano da Silva', handle: '@fulano' })).startsWith('h:'));
check('nome quando nao ha handle nem perfil', authorKeyOf(media(7, { name: 'Fulano da Silva' })).startsWith('n:'));
check(
  '@joao no Reddit nao e @joao no X',
  authorKeyOf(media(8, { name: 'Joao', handle: '@joao' }, 'https://reddit.com/r/a')) !== authorKeyOf(media(9, { name: 'Joao', handle: '@joao' }, 'https://x.com/a'))
);
check('handle de 1 caractere e ignorado', !authorKeyOf(media(10, { name: '', handle: '@x' })).startsWith('h:'));

console.log('\n[author-identity] groupMediaByAuthor');
const mesmaPessoa = Array.from({ length: 15 }, (_, i) => media(100 + i, { name: 'Fulano', profileUrl: 'https://x.com/fulano' }));
const umGrupo = groupMediaByAuthor(mesmaPessoa);
check('15 publicacoes do mesmo perfil viram 1 grupo', umGrupo.groups.length === 1 && umGrupo.groups[0].items.length === 15, JSON.stringify(umGrupo.groups.map((g) => g.items.length)));
check('nada sobra sem autor', umGrupo.ungrouped.length === 0);

const misturado: MediaItem[] = [
  media(200, { name: 'Beltrana', profileUrl: 'https://x.com/beltrana' }),
  media(201, null),
  media(202, { name: 'Fulano', profileUrl: 'https://x.com/fulano' }),
  media(203, { name: 'Beltrana', profileUrl: 'https://twitter.com/Beltrana/status/9' }),
  media(204, null),
];
const grupos = groupMediaByAuthor(misturado);
check('2 grupos e 2 sem autor', grupos.groups.length === 2 && grupos.ungrouped.length === 2, JSON.stringify({ g: grupos.groups.length, u: grupos.ungrouped.length }));
check('ordem do grupo = ordem do primeiro item', grupos.groups[0].label === 'Beltrana' && grupos.groups[1].label === 'Fulano', JSON.stringify(grupos.groups.map((g) => g.label)));
check('permalink e perfil da mesma pessoa caem no mesmo grupo', grupos.groups[0].items.length === 2, JSON.stringify(grupos.groups[0].items.map((i) => i.id)));
check(
  'nenhuma midia se perde ao agrupar',
  grupos.groups.reduce((n, g) => n + g.items.length, 0) + grupos.ungrouped.length === misturado.length
);

const semNome = groupMediaByAuthor([media(300, { name: '', handle: '@canal', profileUrl: 'https://youtube.com/@canal' })]);
check('rotulo cai no handle quando nao ha nome', semNome.groups[0].label === '@canal', semNome.groups[0].label);

const avatarTardio = groupMediaByAuthor([
  media(400, { name: 'Fulano', profileUrl: 'https://x.com/fulano' }),
  media(401, { name: 'Fulano', profileUrl: 'https://x.com/fulano', avatar: 'https://cdn/av.jpg' }),
]);
check('avatar do grupo vem do primeiro item que tiver um', avatarTardio.groups[0].avatar === 'https://cdn/av.jpg', String(avatarTardio.groups[0].avatar));

console.log('\n[author-identity] texto de interface nao vira autor');
// Caso real (youtube.com, 2026-09-17): o tooltip de velocidade do player ("2x") era lido como
// autor e 13 miniaturas eram agrupadas como "da mesma pessoa".
check('"2x" nao e nome de autor', !isPlausibleAuthorName('2x'));
check('"1.5x" nao e nome de autor', !isPlausibleAuthorName('1.5x'));
check('duracao "10:32" nao e nome de autor', !isPlausibleAuthorName('10:32'));
check('contador "1.234" nao e nome de autor', !isPlausibleAuthorName('1.234'));
check('nome real e aceito', isPlausibleAuthorName('Fulano da Silva'));
check('handle real e aceito', isPlausibleAuthorName('@fulano'));
check('nome com numero no meio e aceito', isPlausibleAuthorName('user2024'));
const falsoAutor = Array.from({ length: 13 }, (_, i) => media(600 + i, { name: '2x' }, 'https://www.youtube.com/watch?v=a'));
const falso = groupMediaByAuthor(falsoAutor);
check('13 miniaturas com autor "2x" NAO viram um grupo', falso.groups.length === 0 && falso.ungrouped.length === 13, JSON.stringify({ g: falso.groups.length, u: falso.ungrouped.length }));
check('handle "@2x" tambem nao agrupa', authorKeyOf(media(700, { name: '', handle: '@2x' })) === '');
check(
  'perfil comprovado por URL agrupa mesmo com nome estranho',
  authorKeyOf(media(701, { name: '2x', profileUrl: 'https://www.youtube.com/@canal' })) === 'p:youtube.com/@canal'
);

console.log('\n[author-identity] countAuthors');
check('conta autores distintos', countAuthors(misturado) === 2, String(countAuthors(misturado)));
check('lista sem autor -> 0', countAuthors([media(500, null), media(501, null)]) === 0);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
