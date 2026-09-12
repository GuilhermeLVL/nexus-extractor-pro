import { generateOSINTDorks, getWaybackSaveUrl, getArchiveTodayUrl } from '../src/utils/forensicsAndProcessing';
import { MediaItem } from '../src/types';

console.log('🧪 Testando Gerador de Dorks OSINT & Proveniência...');

const mockItem: MediaItem = {
  id: 1,
  src: 'https://images.unsplash.com/photo-1513694203232-719a280e022f',
  type: 'img',
  title: 'Explorando as luzes do centro histórico ao entardecer',
  sourceDomain: 'pulse.social',
  sourceUrl: 'https://pulse.social/post/1',
  postUrl: 'https://pulse.social/@marina_creative/status/post-1',
  contextualData: {
    author: {
      name: 'Marina Santos',
      handle: '@marina_creative',
    },
    caption: 'Explorando as luzes do centro histórico ao entardecer. Arquitetura fascinante! ✨📸',
    commentsCount: 24,
    commentsSample: [
      {
        id: 'c1',
        author: 'Lucas Mendes',
        text: 'Que foto espetacular! Olha esse ângulo.',
      }
    ],
  }
};

const dorks = generateOSINTDorks(mockItem);
console.log(`✅ Gerou ${dorks.length} dorks/queries de busca.`);

if (dorks.length < 4) {
  throw new Error('Deveria gerar pelo menos 4 dorks!');
}

const waybackSave = getWaybackSaveUrl(mockItem.postUrl!);
console.log('✅ Wayback save URL:', waybackSave);
if (!waybackSave.includes('web.archive.org/save/')) {
  throw new Error('URL de salvamento do Wayback incorreta');
}

const archiveToday = getArchiveTodayUrl(mockItem.postUrl!);
console.log('✅ Archive.today URL:', archiveToday);
if (!archiveToday.includes('archive.today/newest/')) {
  throw new Error('URL do Archive.today incorreta');
}

console.log('🎉 Todos os testes de OSINT e Dorking passaram com sucesso!');
