/**
 * Testes Unitarios e Integrados de Extracao para Plataformas Reais da Internet
 * (Execucao nativa sem dependencias externas via MockDOM especializado)
 * 
 * Valida os adaptadores de:
 * 1. X / Twitter (tweets, autor, ?name=orig)
 * 2. YouTube (titulo real, canal, descricao, thumbnail maxresdefault)
 * 3. Reddit (posts, shreddit, comentarios, i.redd.it)
 * 4. Instagram (furo de overlay ._aagw, autor, legenda)
 * 5. Facebook (posts de feed, div[dir=auto], fbcdn.net)
 * 6. Pinterest (upgrade /originals/)
 * 7. Streaming Adulto / Pornhub (titulo, criador, views, tags, poster, stream em script)
 * 
 * Regra estrita: Zero emojis.
 */

import { extractFromSpecializedPlatform, matchesHost } from '../src/services/capture/socialAndMediaPlatformAdapters';
import { extractMainContentFromDoc, extractPageMetadata } from '../src/services/capture/pageContentExtractor';

// Mock minimalista de elemento DOM com suporte aos seletores necessarios
class MockElement {
  public tagName: string;
  public attributes: Record<string, string> = {};
  public textContent: string = '';
  public children: MockElement[] = [];
  public src: string = '';
  public poster: string = '';
  public href: string = '';

  constructor(tagName: string, attrs: Record<string, string> = {}, text: string = '') {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this.textContent = text;
    if (attrs.src) this.src = attrs.src;
    if (attrs.poster) this.poster = attrs.poster;
    if (attrs.href) this.href = attrs.href;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  setAttribute(name: string, val: string): void {
    this.attributes[name] = val;
    if (name === 'src') this.src = val;
    if (name === 'poster') this.poster = val;
    if (name === 'href') this.href = val;
  }

  public parent: MockElement | null = null;

  appendChild(child: MockElement): void {
    child.parent = this;
    this.children.push(child);
  }

  remove(): void {
    if (this.parent) {
      this.parent.children = this.parent.children.filter((c) => c !== this);
      this.parent = null;
    }
  }

  querySelector(selector: string): MockElement | null {
    const list = this.querySelectorAll(selector);
    return list.length > 0 ? list[0] : null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const results: MockElement[] = [];
    const selectorGroups = selector.split(',').map((s) => s.trim());

    for (const group of selectorGroups) {
      const parts = group.split(/\s+/).filter(Boolean);
      if (parts.length === 1) {
        const sel = parts[0];
        const traverse = (el: MockElement) => {
          if (this.matchesSelector(el, sel) && !results.includes(el)) {
            results.push(el);
          }
          for (const c of el.children) traverse(c);
        };
        for (const c of this.children) traverse(c);
      } else if (parts.length === 2) {
        const [parentSel, childSel] = parts;
        const traverse = (el: MockElement) => {
          if (this.matchesSelector(el, parentSel)) {
            const findChildren = (sub: MockElement) => {
              if (this.matchesSelector(sub, childSel) && !results.includes(sub)) {
                results.push(sub);
              }
              for (const sc of sub.children) findChildren(sc);
            };
            for (const sc of el.children) findChildren(sc);
          }
          for (const c of el.children) traverse(c);
        };
        for (const c of this.children) traverse(c);
      }
    }

    return results;
  }

  private matchesSelector(el: MockElement, sel: string): boolean {
    if (sel.includes('[') && sel.includes(']')) {
      const match = sel.match(/^([a-zA-Z0-9_-]*)\[([a-zA-Z0-9_-]+)(?:([*~|^$]?=)"?([^"\]]*)"?)?\]$/);
      if (match) {
        const [, tag, attr, op, val] = match;
        if (tag && el.tagName !== tag.toUpperCase()) return false;
        const attrVal = el.attributes[attr] || (el as any)[attr];
        if (attrVal === undefined) return false;
        if (!op) return true;
        if (op === '=') return attrVal === val;
        if (op === '*=') return attrVal.includes(val);
      }
    }
    if (sel.includes('.')) {
      const [tag, cls] = sel.split('.');
      if (tag && el.tagName !== tag.toUpperCase()) return false;
      return (el.attributes.class || '').split(/\s+/).includes(cls);
    }
    if (sel.startsWith('#')) {
      return el.attributes.id === sel.slice(1);
    }
    if (/^[a-zA-Z0-9_-]+$/.test(sel)) {
      return el.tagName === sel.toUpperCase();
    }
    return false;
  }

  cloneNode(): MockElement {
    const clone = new MockElement(this.tagName, { ...this.attributes }, this.textContent);
    for (const c of this.children) {
      clone.appendChild(c.cloneNode());
    }
    return clone;
  }
}

class MockDocument {
  public title: string = '';
  public body: MockElement;
  public documentElement: MockElement;

  constructor(title: string = '') {
    this.title = title;
    this.body = new MockElement('body');
    this.documentElement = new MockElement('html');
    this.documentElement.appendChild(this.body);
  }

  querySelector(selector: string): MockElement | null {
    return this.body.querySelector(selector);
  }

  querySelectorAll(selector: string): MockElement[] {
    return this.body.querySelectorAll(selector);
  }

  createElement(tagName: string): MockElement {
    return new MockElement(tagName);
  }
}

let passCount = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`[FALHA] ${message}`);
  }
  passCount++;
  console.log(`  [PASS] ${message}`);
}

async function runRealPlatformTests() {
  console.log('========================================================');
  console.log('TESTES DE EXTRACAO EM PLATAFORMAS REAIS DA INTERNET');
  console.log('========================================================\n');

  // [1] X / Twitter
  console.log('[1/7] Testando Extracao no X (Twitter)...');
  const twitterDoc = new MockDocument('Elon Musk no X: "Nexus Extractor Pro v2..."');
  const tweetArticle = new MockElement('article', { 'data-testid': 'tweet' });
  const userName = new MockElement('div', { 'data-testid': 'User-Name' }, 'Elon Musk @elonmusk');
  const tweetText = new MockElement('div', { 'data-testid': 'tweetText' }, 'Nexus Extractor Pro lancado com dossie factual e extrator universal de midias.');
  const timeEl = new MockElement('time', { datetime: '2026-09-14T01:00:00.000Z' }, '14 de set');
  const tweetImg = new MockElement('img', {
    src: 'https://pbs.twimg.com/media/GZ12345?format=jpg&name=small',
    alt: 'Foto do Tweet',
  });
  tweetArticle.appendChild(userName);
  tweetArticle.appendChild(tweetText);
  tweetArticle.appendChild(timeEl);
  tweetArticle.appendChild(tweetImg);
  twitterDoc.body.appendChild(tweetArticle);

  const twitterData = extractFromSpecializedPlatform(twitterDoc as unknown as Document, 'https://x.com/elonmusk/status/183456789');
  assert(twitterData !== null, 'Adaptador do X identificou a plataforma');
  assert(twitterData?.platformName === 'X (Twitter)', 'Nome da plataforma e X (Twitter)');
  assert(twitterData?.author?.includes('Elon Musk') === true, 'Autor extraido com precisao');
  assert(twitterData?.content.includes('Nexus Extractor Pro lancado') === true, 'Texto do tweet capturado');
  assert(twitterData?.mediaUrls[0]?.src.includes('name=orig') === true, 'Imagem do X promovida para name=orig');

  // [2] YouTube
  console.log('\n[2/7] Testando Extracao no YouTube...');
  const ytDoc = new MockDocument('Como Funciona o Dossie Investigativo - YouTube');
  const ytHeading = new MockElement('h1', { class: 'ytd-watch-metadata' });
  const ytFmtStr = new MockElement('yt-formatted-string', {}, 'Como Funciona o Dossie Investigativo');
  ytHeading.appendChild(ytFmtStr);
  const ytChannel = new MockElement('div', { id: 'channel-name' });
  const ytChannelLink = new MockElement('a', {}, 'Canal Tecnologia e OSINT');
  ytChannel.appendChild(ytChannelLink);
  const ytInfo = new MockElement('div', { id: 'info-strings' });
  const ytInfoFmt = new MockElement('yt-formatted-string', {}, '1.250.000 visualizacoes • ha 2 dias');
  ytInfo.appendChild(ytInfoFmt);
  const ytDesc = new MockElement('div', { id: 'description-inline-expander' }, 'Neste video apresentamos a arquitetura do novo sistema de investigacao factual com extracao de midias.');
  ytDoc.body.appendChild(ytHeading);
  ytDoc.body.appendChild(ytChannel);
  ytDoc.body.appendChild(ytInfo);
  ytDoc.body.appendChild(ytDesc);

  const ytData = extractFromSpecializedPlatform(ytDoc as unknown as Document, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert(ytData !== null, 'Adaptador do YouTube identificou a plataforma');
  assert(ytData?.title.includes('Dossie Investigativo') === true, 'Titulo real do video extraido');
  assert(ytData?.author === 'Canal Tecnologia e OSINT', 'Nome do canal extraido');
  assert(ytData?.mediaUrls[0]?.src === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg', 'Thumbnail em maxresdefault gerada');

  // [3] Reddit
  console.log('\n[3/7] Testando Extracao no Reddit...');
  const redditDoc = new MockDocument('Nova ferramenta de investigacao OSINT : r/osint');
  const postTitle = new MockElement('h1', { slot: 'title' }, 'Nova ferramenta de investigacao OSINT disponivel');
  const postAuthor = new MockElement('a', { href: '/user/investigador_pro' }, 'investigador_pro');
  const postBody = new MockElement('div', { slot: 'text-body' }, 'Testamos o sistema com 100 links complexos e o resultado superou expectativas.');
  const postComment = new MockElement('shreddit-comment');
  const commAuthor = new MockElement('a', { href: '/user/analista_seg' }, 'analista_seg');
  const commText = new MockElement('div', { slot: 'comment' }, 'Excelente arquitetura, especialmente a ligacao de Claim para Evidence.');
  postComment.appendChild(commAuthor);
  postComment.appendChild(commText);
  const redditImg = new MockElement('img', { src: 'https://preview.redd.it/xyz123.jpg?width=640&crop=smart' });
  redditDoc.body.appendChild(postTitle);
  redditDoc.body.appendChild(postAuthor);
  redditDoc.body.appendChild(postBody);
  redditDoc.body.appendChild(postComment);
  redditDoc.body.appendChild(redditImg);

  const redditData = extractFromSpecializedPlatform(redditDoc as unknown as Document, 'https://www.reddit.com/r/osint/comments/12345/ferramenta/');
  assert(redditData !== null, 'Adaptador do Reddit identificou a plataforma');
  assert(redditData?.title.includes('investigacao OSINT') === true, 'Titulo do post capturado');
  assert(redditData?.author === 'investigador_pro', 'Autor do post extraido');
  assert(redditData?.content.includes('analista_seg') === true, 'Comentarios relevantes capturados');
  assert(redditData?.mediaUrls[0]?.src === 'https://i.redd.it/xyz123.jpg', 'Imagem promovida de preview.redd.it para i.redd.it');

  // [4] Instagram
  console.log('\n[4/7] Testando Extracao no Instagram...');
  const instaDoc = new MockDocument('Publicacao de @perfil_oficial no Instagram');
  const instaHeader = new MockElement('header');
  const instaUser = new MockElement('h2', {}, 'perfil_oficial');
  instaHeader.appendChild(instaUser);
  const instaCaption = new MockElement('span', { class: '_aacl' }, 'Bastidores do desenvolvimento do Nexus Extractor Pro em primeira mao.');
  const instaOverlay = new MockElement('div', { class: '_aagw' });
  const instaImg = new MockElement('img', { src: 'https://scontent-gru2-1.cdninstagram.com/v/t51.2885-15/456_n.jpg', alt: 'Foto no Instagram' });
  instaDoc.body.appendChild(instaHeader);
  instaDoc.body.appendChild(instaCaption);
  instaDoc.body.appendChild(instaOverlay);
  instaDoc.body.appendChild(instaImg);

  const instaData = extractFromSpecializedPlatform(instaDoc as unknown as Document, 'https://www.instagram.com/p/C_123456/');
  assert(instaData !== null, 'Adaptador do Instagram identificou a plataforma');
  assert(instaData?.author === 'perfil_oficial', 'Autor do Instagram extraido');
  assert(instaData?.content.includes('Bastidores do desenvolvimento') === true, 'Legenda extraida');
  assert(instaData?.mediaUrls.length === 1, 'Foto capturada furando overlay');

  // [5] Facebook
  console.log('\n[5/7] Testando Extracao no Facebook...');
  const fbDoc = new MockDocument('Feed de Noticias do Facebook');
  const fbFeed = new MockElement('div', { role: 'feed' });
  const fbArticle = new MockElement('div', { role: 'article' });
  const fbAuthor = new MockElement('h2');
  const fbStrong = new MockElement('strong', {}, 'Pagina de Jornalismo Investigativo');
  fbAuthor.appendChild(fbStrong);
  const fbText = new MockElement('div', { dir: 'auto' }, 'Relatorio especial sobre preservacao de provas digitais na web moderna.');
  const fbImg = new MockElement('img', { src: 'https://scontent.fbfp1-1.fna.fbcdn.net/v/t39.30808-6/789_n.jpg', alt: 'Infografico' });
  fbArticle.appendChild(fbAuthor);
  fbArticle.appendChild(fbText);
  fbArticle.appendChild(fbImg);
  fbFeed.appendChild(fbArticle);
  fbDoc.body.appendChild(fbFeed);

  const fbData = extractFromSpecializedPlatform(fbDoc as unknown as Document, 'https://www.facebook.com/jornalismo/posts/1000');
  assert(fbData !== null, 'Adaptador do Facebook identificou a plataforma');
  assert(fbData?.author === 'Pagina de Jornalismo Investigativo', 'Autor do Facebook extraido');
  assert(fbData?.content.includes('Relatorio especial sobre preservacao') === true, 'Conteudo do post capturado');
  assert(fbData?.mediaUrls.length === 1, 'Imagem do Facebook capturada');

  // [6] Pinterest
  console.log('\n[6/7] Testando Extracao no Pinterest...');
  const pinDoc = new MockDocument('Design Minimalista no Pinterest');
  const pinTitle = new MockElement('h1', { 'data-test-id': 'pin-title' }, 'Paleta Escura para Investigacao Visual');
  const pinDesc = new MockElement('div', { 'data-test-id': 'pin-description' }, 'Referencias de design limpo e de alta densidade sem emojis.');
  const pinImg = new MockElement('img', { src: 'https://i.pinimg.com/236x/ab/cd/ef/abcdef.jpg', alt: 'Pin' });
  pinDoc.body.appendChild(pinTitle);
  pinDoc.body.appendChild(pinDesc);
  pinDoc.body.appendChild(pinImg);

  const pinData = extractFromSpecializedPlatform(pinDoc as unknown as Document, 'https://www.pinterest.com/pin/123456789/');
  assert(pinData !== null, 'Adaptador do Pinterest identificou a plataforma');
  assert(pinData?.mediaUrls[0]?.src === 'https://i.pinimg.com/originals/ab/cd/ef/abcdef.jpg', 'Resolucao promovida para /originals/');

  // [7] Streaming Adulto (Pornhub, etc.)
  console.log('\n[7/7] Testando Extracao em Plataforma de Streaming Adulto (Pornhub)...');
  const phDoc = new MockDocument('Documentario de Investigacao - Pornhub.com');
  const phTitle = new MockElement('h1', { class: 'inlineFree' }, 'Documentario Completo sobre Seguranca Cibernetica');
  const phUserWrap = new MockElement('div', { class: 'usernameWrap' });
  const phUserLink = new MockElement('a', { class: 'bolded' }, 'Canal Oficial de Seguranca');
  phUserWrap.appendChild(phUserLink);
  const phViews = new MockElement('div', { class: 'views' });
  const phCount = new MockElement('span', { class: 'count' }, '450.000');
  phViews.appendChild(phCount);
  const phCatWrap = new MockElement('div', { class: 'categoriesWrapper' });
  const phCat1 = new MockElement('a', {}, 'Documentarios');
  const phCat2 = new MockElement('a', {}, 'Educativo');
  phCatWrap.appendChild(phCat1);
  phCatWrap.appendChild(phCat2);
  const phVideo = new MockElement('video', { poster: 'https://ci.phncdn.com/videos/2026/poster_max.jpg' });
  const phScript = new MockElement(
    'script',
    {},
    'var flashvars = {"mediaDefinitions": [{"format": "mp4", "quality": "1080", "videoUrl": "https://cv.phncdn.com/videos/stream_1080p.mp4"}]};'
  );
  phDoc.body.appendChild(phTitle);
  phDoc.body.appendChild(phUserWrap);
  phDoc.body.appendChild(phViews);
  phDoc.body.appendChild(phCatWrap);
  phDoc.body.appendChild(phVideo);
  phDoc.body.appendChild(phScript);

  const phData = extractFromSpecializedPlatform(phDoc as unknown as Document, 'https://www.pornhub.com/view_video.php?viewkey=ph12345');
  assert(phData !== null, 'Adaptador identificou a plataforma de streaming adulto');
  assert(phData?.title.includes('Seguranca Cibernetica') === true, 'Titulo real do video extraido');
  assert(phData?.author === 'Canal Oficial de Seguranca', 'Criador/Canal extraido');
  assert(phData?.content.includes('Categorias e Tags: Documentarios, Educativo') === true, 'Categorias e tags catalogadas');
  assert(phData?.mediaUrls.some((m) => m.src.includes('stream_1080p.mp4')) === true, 'Stream MP4 extraido do script do player');
  assert(phData?.mediaUrls.some((m) => m.src.includes('poster_max.jpg')) === true, 'Poster do player capturado');

  // Integracao com extractMainContentFromDoc
  const fullExtracted = extractMainContentFromDoc(phDoc as unknown as Document, 'https://www.pornhub.com/view_video.php?viewkey=ph12345');
  assert(fullExtracted.cleanParagraphs.length > 0, 'Integracao com extractMainContentFromDoc retornou paragrafos limpos');
  assert(fullExtracted.images.length > 0, 'Integracao retornou midias extraidas');

  // [8] Correspondencia exata de dominio (sem falso positivo por substring)
  console.log('\n[8] Testando correspondencia exata de hostname...');
  assert(matchesHost('x.com', 'x.com') === true, 'matchesHost: x.com casa com x.com');
  assert(matchesHost('sub.x.com', 'x.com') === true, 'matchesHost: sub.x.com casa com x.com');
  assert(matchesHost('mobile.twitter.com', 'twitter.com') === true, 'matchesHost: mobile.twitter.com casa com twitter.com');
  assert(matchesHost('dropbox.com', 'x.com') === false, 'matchesHost: dropbox.com NAO casa com x.com');
  assert(matchesHost('www.netflix.com', 'x.com') === false, 'matchesHost: netflix.com NAO casa com x.com');
  assert(matchesHost('xbox.com', 'x.com') === false, 'matchesHost: xbox.com NAO casa com x.com');
  assert(matchesHost('notfb.com', 'fb.com') === false, 'matchesHost: notfb.com NAO casa com fb.com');

  for (const falseUrl of ['https://www.dropbox.com/s/abc/file', 'https://www.xbox.com/pt-BR', 'https://www.netflix.com/browse']) {
    const r = extractFromSpecializedPlatform(twitterDoc as unknown as Document, falseUrl);
    assert(r === null || r.platformName !== 'X (Twitter)', `${new URL(falseUrl).hostname} nao e tratado como X`);
  }
  for (const xUrl of ['https://x.com/a/status/1', 'https://sub.x.com/a/status/1', 'https://twitter.com/a/status/1']) {
    const r = extractFromSpecializedPlatform(twitterDoc as unknown as Document, xUrl);
    assert(r?.platformName === 'X (Twitter)', `${new URL(xUrl).hostname} e tratado como X`);
  }

  // [9] Pagina de artigo com <video> preserva os paragrafos do artigo
  console.log('\n[9] Testando artigo com <video> embutido...');
  const articleDoc = new MockDocument('Reportagem sobre preservacao digital');
  articleDoc.documentElement.setAttribute('lang', 'en-US');
  const articleEl = new MockElement('article');
  const articleH1 = new MockElement('h1', {}, 'Reportagem sobre preservacao digital');
  const articleP1 = new MockElement('p', {}, 'Primeiro paragrafo do artigo com conteudo textual suficiente para ser capturado.');
  const articleP2 = new MockElement('p', {}, 'Segundo paragrafo do artigo descrevendo a metodologia de coleta de evidencias.');
  const articleVideo = new MockElement('video', { poster: 'https://cdn.example.com/poster.jpg', src: 'https://cdn.example.com/clip.mp4' });
  articleEl.appendChild(articleH1);
  articleEl.appendChild(articleP1);
  articleEl.appendChild(articleVideo);
  articleEl.appendChild(articleP2);
  articleDoc.body.appendChild(articleEl);

  const articleUrl = 'https://news.example.com/2026/09/reportagem';
  assert(extractFromSpecializedPlatform(articleDoc as unknown as Document, articleUrl) === null, 'Artigo generico com <video> nao e roteado para adaptador especializado');
  const articleExtracted = extractMainContentFromDoc(articleDoc as unknown as Document, articleUrl);
  assert(articleExtracted.cleanParagraphs.some((p) => p.startsWith('Primeiro paragrafo do artigo')), 'Primeiro paragrafo do artigo preservado');
  assert(articleExtracted.cleanParagraphs.some((p) => p.startsWith('Segundo paragrafo do artigo')), 'Segundo paragrafo do artigo preservado');
  const articleMeta = extractPageMetadata(articleDoc as unknown as Document, articleUrl);
  assert(articleMeta.language === 'en', 'Idioma detectado de <html lang> (sem forcar pt)');
  assert(articleMeta.title === 'Reportagem sobre preservacao digital', 'Titulo real preservado');

  // [10] X sem tweets retorna null (extracao generica assume)
  console.log('\n[10] Testando X sem tweets...');
  const emptyXDoc = new MockDocument('X');
  emptyXDoc.body.appendChild(new MockElement('div', {}, 'Carregando...'));
  assert(extractFromSpecializedPlatform(emptyXDoc as unknown as Document, 'https://x.com/home') === null, 'Adaptador do X retorna null sem tweets');
  const noLangMeta = extractPageMetadata(emptyXDoc as unknown as Document, 'https://x.com/home');
  assert(noLangMeta.language === undefined, 'Sem <html lang>, idioma fica indefinido');

  console.log('\n========================================================');
  console.log(`TODOS OS ${passCount} CRITERIOS DE PLATAFORMAS REAIS PASSARAM`);
  console.log('========================================================\n');
}

runRealPlatformTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
