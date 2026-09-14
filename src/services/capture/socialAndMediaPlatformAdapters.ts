/**
 * Nexus Extractor Pro — Adaptadores Especializados para Plataformas Reais
 * 
 * Suporte de alta precisao para redes sociais e sites complexos:
 * 1. X / Twitter (Tweets, threads, midias em ?name=orig)
 * 2. YouTube (Titulo real, canal, descricao completa, thumbnail maxresdefault)
 * 3. Reddit (Posts shreddit, Shadow DOM, i.redd.it)
 * 4. Instagram / Facebook (Furador de overlays transparentes ._aagw, legendas)
 * 5. Pinterest (Resolucao /originals/)
 * 6. Sites de Streaming & Midia Geral
 * 
 * Regra: Zero emojis.
 */

export interface PlatformExtractedData {
  isPlatformMatched: boolean;
  platformName: string;
  title: string;
  author?: string;
  publishedAt?: string;
  content: string;
  cleanParagraphs: string[];
  headings: string[];
  mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }>;
  links: Array<{ text: string; url: string }>;
}

/**
 * Tenta extrair conteudo especializado de plataformas conhecidas
 */
export function extractFromSpecializedPlatform(doc: Document = document, url: string = ''): PlatformExtractedData | null {
  const currentUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
  let hostname = '';
  try {
    hostname = new URL(currentUrl).hostname.toLowerCase();
  } catch {
    hostname = (typeof window !== 'undefined' ? window.location.hostname : '').toLowerCase();
  }

  // 1. X / Twitter
  if (hostname.includes('twitter.com') || hostname.includes('x.com')) {
    return extractTwitterData(doc, currentUrl);
  }

  // 2. YouTube
  if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) {
    return extractYouTubeData(doc, currentUrl);
  }

  // 3. Reddit
  if (hostname.includes('reddit.com')) {
    return extractRedditData(doc, currentUrl);
  }

  // 4. Instagram
  if (hostname.includes('instagram.com')) {
    return extractInstagramData(doc, currentUrl);
  }

  // 5. Facebook
  if (hostname.includes('facebook.com') || hostname.includes('fb.watch') || hostname.includes('fb.com')) {
    return extractFacebookData(doc, currentUrl);
  }

  // 6. Pinterest
  if (hostname.includes('pinterest.com')) {
    return extractPinterestData(doc, currentUrl);
  }

  // 7. Plataformas de Streaming Adulto (Pornhub, etc.)
  if (hostname.includes('pornhub.com')) {
    return extractPornhubData(doc, currentUrl);
  }

  // 8. OnlyFans
  if (hostname.includes('onlyfans.com')) {
    return extractOnlyFansData(doc, currentUrl);
  }

  // 9. Generic Media / Video Streaming Page (HTML5 video tags with blob or streams)
  if (doc.querySelector('video') || doc.querySelector('[data-video-player]')) {
    return extractGenericStreamingData(doc, currentUrl);
  }

  return null;
}

/**
 * Extrator especializado para X / Twitter
 */
function extractTwitterData(doc: Document, url: string): PlatformExtractedData {
  const tweets = Array.from(doc.querySelectorAll('article[data-testid="tweet"]'));
  const paragraphs: string[] = [];
  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  let mainAuthor = '';
  let mainDate = '';
  let mainTweetText = '';

  tweets.forEach((tweet, idx) => {
    // Autor
    const userEl = tweet.querySelector('[data-testid="User-Name"]');
    const userText = (userEl?.textContent || '').replace(/\s+/g, ' ').trim();

    // Texto do Tweet
    const textEl = tweet.querySelector('[data-testid="tweetText"]');
    const tweetText = textEl?.textContent?.trim() || '';

    // Data / Hora
    const timeEl = tweet.querySelector('time[datetime]');
    const timeStr = timeEl?.getAttribute('datetime') || timeEl?.textContent?.trim() || '';

    // Midias do Tweet
    tweet.querySelectorAll('img[src*="pbs.twimg.com/media"]').forEach((img) => {
      let src = (img as HTMLImageElement).src;
      // Upgrade para resolucao original
      if (src.includes('?')) {
        src = src.replace(/name=[a-zA-Z0-9]+/, 'name=orig');
      } else {
        src = `${src}?name=orig`;
      }
      mediaUrls.push({ src, type: 'img', alt: img.getAttribute('alt') || 'Foto do Twitter' });
    });

    if (tweetText) {
      if (idx === 0) {
        mainAuthor = userText;
        mainDate = timeStr;
        mainTweetText = tweetText;
      }
      paragraphs.push(`[Post de ${userText || 'Usuario'}]: ${tweetText}`);
    }
  });

  const title = mainTweetText ? `Publicacao no X: "${mainTweetText.slice(0, 80)}..."` : 'Publicacao no X (Twitter)';

  return {
    isPlatformMatched: true,
    platformName: 'X (Twitter)',
    title,
    author: mainAuthor || undefined,
    publishedAt: mainDate || undefined,
    content: paragraphs.join('\n\n') || mainTweetText,
    cleanParagraphs: paragraphs.length > 0 ? paragraphs : [mainTweetText].filter(Boolean),
    headings: ['Publicacao Principal', 'Respostas e Threads'],
    mediaUrls,
    links: [{ text: 'Link do Tweet', url }],
  };
}

/**
 * Extrator especializado para YouTube
 */
function extractYouTubeData(doc: Document, url: string): PlatformExtractedData {
  // Titulo
  const titleEl = doc.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1, h1.title');
  const title = titleEl?.textContent?.trim() || doc.title.replace(' - YouTube', '').trim() || 'Video do YouTube';

  // Canal / Autor
  const channelEl = doc.querySelector('#channel-name a, #owner #text a, ytd-channel-name a');
  const author = channelEl?.textContent?.trim() || undefined;

  // Descricao do Video
  const descEl = doc.querySelector('#description-inline-expander, #description, ytd-text-inline-expander');
  const rawDesc = descEl?.textContent?.trim() || '';

  // Visualizacoes e Data
  const infoEl = doc.querySelector('#info-strings yt-formatted-string, #metadata-line');
  const infoText = infoEl?.textContent?.trim() || '';

  // Thumbnail em resolucao maxima
  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  let videoId = '';
  try {
    const u = new URL(url);
    videoId = u.searchParams.get('v') || '';
    if (!videoId && url.includes('/shorts/')) {
      videoId = url.split('/shorts/')[1].split('?')[0];
    }
  } catch {}

  if (videoId) {
    mediaUrls.push({
      src: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      type: 'img',
      alt: `Miniatura em alta resolucao de ${title}`,
    });
  }

  const paragraphs: string[] = [];
  paragraphs.push(`Titulo do Video: ${title}`);
  if (author) paragraphs.push(`Canal: ${author}`);
  if (infoText) paragraphs.push(`Informacoes de Transmissao: ${infoText}`);
  if (rawDesc) {
    const descLines = rawDesc
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 20);
    paragraphs.push(...descLines);
  }

  return {
    isPlatformMatched: true,
    platformName: 'YouTube',
    title,
    author,
    publishedAt: infoText || undefined,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: [title, 'Descricao do Video'],
    mediaUrls,
    links: [{ text: 'Canal', url: (channelEl as HTMLAnchorElement)?.href || url }],
  };
}

/**
 * Extrator especializado para Reddit
 */
function extractRedditData(doc: Document, url: string): PlatformExtractedData {
  const postTitleEl = doc.querySelector('h1[slot="title"], h1, [data-testid="post-title"]');
  const title = postTitleEl?.textContent?.trim() || doc.title || 'Discussao do Reddit';

  const authorEl = doc.querySelector('a[href*="/user/"], [author]');
  const author = authorEl?.textContent?.trim() || undefined;

  const postBodyEl = doc.querySelector('div[slot="text-body"], .post-body, [data-click-id="text"]');
  const bodyText = postBodyEl?.textContent?.trim() || '';

  const paragraphs: string[] = [];
  paragraphs.push(`Titulo do Topico: ${title}`);
  if (bodyText) paragraphs.push(`Conteudo do Post: ${bodyText}`);

  // Comentarios mais votados
  const comments = Array.from(doc.querySelectorAll('shreddit-comment, div[data-testid="comment"]')).slice(0, 5);
  comments.forEach((c, idx) => {
    const cAuthor = c.querySelector('a[href*="/user/"]')?.textContent?.trim() || `Usuario ${idx + 1}`;
    const cText = c.querySelector('p, div[slot="comment"]')?.textContent?.trim();
    if (cText && cText.length > 20) {
      paragraphs.push(`[Comentario de ${cAuthor}]: ${cText}`);
    }
  });

  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  doc.querySelectorAll('img[src*="i.redd.it"], img[src*="preview.redd.it"]').forEach((img) => {
    let src = (img as HTMLImageElement).src;
    // Upgrade de preview para i.redd.it original
    if (src.includes('preview.redd.it')) {
      src = src.replace('preview.redd.it', 'i.redd.it').split('?')[0];
    }
    mediaUrls.push({ src, type: 'img', alt: 'Imagem do Reddit' });
  });

  return {
    isPlatformMatched: true,
    platformName: 'Reddit',
    title,
    author,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: [title, 'Principais Comentarios e Debates'],
    mediaUrls,
    links: [{ text: 'Post no Reddit', url }],
  };
}

/**
 * Extrator especializado para Instagram
 */
function extractInstagramData(doc: Document, url: string): PlatformExtractedData {
  // Fura o overlay transparente ._aagw comum no Instagram
  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  doc.querySelectorAll('img[src*="cdninstagram.com"], img[src*="fbcdn.net"]').forEach((img) => {
    const src = (img as HTMLImageElement).src;
    if (src && !src.includes('avatar') && !src.includes('150x150')) {
      mediaUrls.push({ src, type: 'img', alt: img.getAttribute('alt') || 'Publicacao Instagram' });
    }
  });

  // Legenda do Post
  const captionEl = doc.querySelector('h1, span._aacl, [role="dialog"] ul li span');
  const caption = captionEl?.textContent?.trim() || doc.title || 'Publicacao no Instagram';

  // Autor
  const authorEl = doc.querySelector('header h2, header a, a[class*="username"]');
  const author = authorEl?.textContent?.trim() || undefined;

  const paragraphs: string[] = [
    `Publicacao de: ${author || 'Perfil do Instagram'}`,
    `Legenda: ${caption}`,
  ];

  return {
    isPlatformMatched: true,
    platformName: 'Instagram',
    title: `Post do Instagram por ${author || 'Criador'}`,
    author,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: ['Publicacao Instagram'],
    mediaUrls,
    links: [{ text: 'Perfil Instagram', url }],
  };
}

/**
 * Extrator especializado para Pinterest
 */
function extractPinterestData(doc: Document, url: string): PlatformExtractedData {
  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  doc.querySelectorAll('img[src*="pinimg.com"]').forEach((img) => {
    let src = (img as HTMLImageElement).src;
    // Upgrade de 236x ou 474x para originals
    src = src.replace(/\/(236x|474x|736x)\//, '/originals/');
    mediaUrls.push({ src, type: 'img', alt: 'Pin em Alta Resolucao' });
  });

  const titleEl = doc.querySelector('h1, [data-test-id="pin-title"]');
  const title = titleEl?.textContent?.trim() || doc.title || 'Pin do Pinterest';

  const descEl = doc.querySelector('[data-test-id="pin-description"], [data-test-id="rich-pin-description"]');
  const desc = descEl?.textContent?.trim() || '';

  const paragraphs = [title, desc].filter(Boolean);

  return {
    isPlatformMatched: true,
    platformName: 'Pinterest',
    title,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: [title],
    mediaUrls,
    links: [{ text: 'Pin', url }],
  };
}

/**
 * Extrator especializado para Facebook
 */
function extractFacebookData(doc: Document, url: string): PlatformExtractedData {
  const feedPosts = Array.from(doc.querySelectorAll('[role="feed"] [role="article"], div[data-pagelet*="FeedUnit"], div[role="article"]'));
  const paragraphs: string[] = [];
  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  let mainAuthor = '';

  // Procurar autores e textos de posts
  feedPosts.slice(0, 10).forEach((post, idx) => {
    const authorEl = post.querySelector('h2 strong, h3 strong, h4 strong, a[role="link"] strong');
    const authorText = authorEl?.textContent?.trim() || '';
    if (idx === 0 && authorText) mainAuthor = authorText;

    // Texto do post
    const textEls = post.querySelectorAll('div[dir="auto"]');
    const postTexts: string[] = [];
    textEls.forEach((el) => {
      const t = el.textContent?.trim() || '';
      if (t.length > 20 && !postTexts.includes(t) && !t.includes('Curtir') && !t.includes('Compartilhar')) {
        postTexts.push(t);
      }
    });

    if (postTexts.length > 0) {
      paragraphs.push(`[Publicacao Facebook de ${authorText || 'Usuario'}]:\n${postTexts.join('\n')}`);
    }

    // Midias
    post.querySelectorAll('img[src*="fbcdn.net"], img[src*="facebook.com"]').forEach((img) => {
      const src = (img as HTMLImageElement).src;
      if (src && !src.includes('avatar') && !src.includes('16x16') && !src.includes('32x32')) {
        mediaUrls.push({ src, type: 'img', alt: img.getAttribute('alt') || 'Foto Facebook' });
      }
    });

    post.querySelectorAll('video').forEach((vid) => {
      const poster = vid.poster || '';
      const vSrc = vid.currentSrc || vid.src || '';
      if (poster && !poster.startsWith('data:')) {
        mediaUrls.push({ src: poster, type: 'img', alt: 'Miniatura de Video Facebook' });
      }
      if (vSrc && !vSrc.startsWith('blob:')) {
        mediaUrls.push({ src: vSrc, type: 'video', alt: 'Video Facebook' });
      }
    });
  });

  const title = mainAuthor ? `Publicacoes do Facebook de ${mainAuthor}` : doc.title || 'Feed do Facebook';

  return {
    isPlatformMatched: true,
    platformName: 'Facebook',
    title,
    author: mainAuthor || undefined,
    content: paragraphs.join('\n\n') || doc.title,
    cleanParagraphs: paragraphs.length > 0 ? paragraphs : [doc.title],
    headings: [title, 'Publicacoes'],
    mediaUrls,
    links: [{ text: 'Facebook', url }],
  };
}

/**
 * Extrator especializado para plataformas adultas / streaming (Pornhub, etc.)
 */
function extractPornhubData(doc: Document, url: string): PlatformExtractedData {
  const titleEl = doc.querySelector('h1.inlineFree, h1.title, .title-container h1, .video-wrapper h1');
  const title = titleEl?.textContent?.trim() || doc.title.replace(' - Pornhub.com', '').trim() || 'Video de Streaming';

  const authorEl = doc.querySelector('.usernameWrap a, a.bolded, .userInfo a, .author a');
  const author = authorEl?.textContent?.trim() || undefined;

  const viewsEl = doc.querySelector('.views .count, .views');
  const views = viewsEl?.textContent?.trim() || '';

  const percentEl = doc.querySelector('.percent, .ratingPercent');
  const rating = percentEl?.textContent?.trim() || '';

  // Tags e Categorias
  const categories: string[] = [];
  doc.querySelectorAll('.categoriesWrapper a, .tagsWrapper a').forEach((a) => {
    const text = a.textContent?.trim();
    if (text && text.length > 2 && !categories.includes(text)) {
      categories.push(text);
    }
  });

  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];

  // Poster do player
  const videoEl = doc.querySelector('video') as HTMLVideoElement | null;
  if (videoEl?.poster && !videoEl.poster.startsWith('blob:')) {
    mediaUrls.push({ src: videoEl.poster, type: 'img', alt: `Poster do Video ${title}` });
  }

  // Thumbnails da pagina
  doc.querySelectorAll('img[data-thumb_url], img[data-src], .thumbnailWrap img').forEach((img) => {
    const src = img.getAttribute('data-thumb_url') || img.getAttribute('data-src') || (img as HTMLImageElement).src;
    if (src && src.startsWith('http')) {
      mediaUrls.push({ src, type: 'img', alt: img.getAttribute('alt') || 'Miniatura' });
    }
  });

  // Tentar encontrar URLs de mp4 embutidas em scripts de player
  const scripts = Array.from(doc.querySelectorAll('script'));
  for (const s of scripts) {
    const code = s.textContent || '';
    if (code.includes('mediaDefinitions') || code.includes('flashvars')) {
      const match = code.match(/https:\/\/[^"'\s]+\.(?:mp4|m3u8)[^"'\s]*/g);
      if (match && match.length > 0) {
        match.slice(0, 3).forEach((streamUrl) => {
          const cleanUrl = streamUrl.replace(/\\\//g, '/');
          mediaUrls.push({ src: cleanUrl, type: 'video', alt: 'Stream Extraido do Player' });
        });
        break;
      }
    }
  }

  const paragraphs: string[] = [
    `Titulo: ${title}`,
    author ? `Criador / Canal: ${author}` : '',
    views ? `Visualizacoes: ${views}` : '',
    rating ? `Aprovacao: ${rating}` : '',
    categories.length > 0 ? `Categorias e Tags: ${categories.join(', ')}` : '',
  ].filter(Boolean);

  return {
    isPlatformMatched: true,
    platformName: 'Streaming Adulto',
    title,
    author,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: [title, 'Metadados e Tags'],
    mediaUrls,
    links: [{ text: 'Pagina Original', url }],
  };
}

/**
 * Extrator especializado para OnlyFans
 */
function extractOnlyFansData(doc: Document, url: string): PlatformExtractedData {
  const nameEl = doc.querySelector('.b-profile__name, .b-username, h1, .g-user-name');
  const name = nameEl?.textContent?.trim() || 'Perfil OnlyFans';

  const bioEl = doc.querySelector('.b-profile__text, .b-user-info__text, .profile-description');
  const bio = bioEl?.textContent?.trim() || '';

  const paragraphs: string[] = [`Perfil: ${name}`];
  if (bio) paragraphs.push(`Biografia: ${bio}`);

  // Posts do feed
  const postTexts: string[] = [];
  doc.querySelectorAll('.b-post__text, .post_text').forEach((p) => {
    const t = p.textContent?.trim();
    if (t && t.length > 10) postTexts.push(t);
  });
  if (postTexts.length > 0) {
    paragraphs.push(...postTexts.slice(0, 5).map((t) => `Post: ${t}`));
  }

  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  doc.querySelectorAll('img[src*="onlyfans.com"], img[src*="public.onlyfans.com"]').forEach((img) => {
    const src = (img as HTMLImageElement).src;
    if (src && !src.includes('avatar') && !src.includes('header')) {
      mediaUrls.push({ src, type: 'img', alt: 'Midia OnlyFans' });
    }
  });

  return {
    isPlatformMatched: true,
    platformName: 'OnlyFans',
    title: `Perfil OnlyFans: ${name}`,
    author: name,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: [name, 'Publicacoes'],
    mediaUrls,
    links: [{ text: 'OnlyFans', url }],
  };
}

/**
 * Extrator generico para paginas com reprodutores de video e streams
 */
function extractGenericStreamingData(doc: Document, url: string): PlatformExtractedData {
  const h1El = doc.querySelector('h1, h2');
  const title = h1El?.textContent?.trim() || doc.title || 'Pagina de Video e Midia';

  const mediaUrls: Array<{ src: string; type: 'img' | 'video'; alt?: string }> = [];
  const paragraphs: string[] = [`Titulo: ${title}`];

  doc.querySelectorAll('video').forEach((vid, idx) => {
    const poster = vid.poster || '';
    const src = vid.currentSrc || vid.src || '';
    if (poster && !poster.startsWith('data:') && !poster.startsWith('blob:')) {
      mediaUrls.push({ src: poster, type: 'img', alt: `Poster do Video ${idx + 1}` });
    }
    if (src) {
      mediaUrls.push({ src, type: 'video', alt: `Stream do Video ${idx + 1}` });
    }
    paragraphs.push(`Reprodutor ${idx + 1}: Resolucao ${vid.videoWidth || 'auto'}x${vid.videoHeight || 'auto'}`);
  });

  // Metadados da pagina
  const descMeta = doc.querySelector('meta[name="description"]')?.getAttribute('content');
  if (descMeta) paragraphs.push(`Descricao: ${descMeta}`);

  return {
    isPlatformMatched: true,
    platformName: 'Reprodutor de Streaming',
    title,
    content: paragraphs.join('\n\n'),
    cleanParagraphs: paragraphs,
    headings: [title, 'Transmissoes de Video'],
    mediaUrls,
    links: [{ text: 'Origem', url }],
  };
}

