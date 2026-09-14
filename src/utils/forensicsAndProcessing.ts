import { MediaItem } from '../types';

/**
 * Nexus Extractor Pro — Industrial Forensics, Media Optimization & Processing Engine
 * Inclui: SHA-256 forense, pHash visual deduplication, SVGO-like sanitizer, CSS->Tailwind v4 e conversão WebP
 */

// 1. CÁLCULO DE HASH CRIPTOGRÁFICO SHA-256 (Padrão Forense OSINT)
export async function calculateSHA256(input: string | ArrayBuffer): Promise<string> {
  try {
    let buffer: ArrayBuffer;
    if (typeof input === 'string') {
      const encoder = new TextEncoder();
      buffer = encoder.encode(input).buffer;
    } else {
      buffer = input;
    }
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Fallback determinístico caso o SubtleCrypto não esteja disponível
    let hash = 0;
    const str = typeof input === 'string' ? input : new Uint8Array(input).join('');
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(64, '0');
  }
}

// 2. DEDUPLICAÇÃO POR HASH PERCEPTUAL (pHash de 64-bits)
export function computePHashFromCanvas(img: HTMLImageElement): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '0'.repeat(16);

    ctx.drawImage(img, 0, 0, 8, 8);
    const imgData = ctx.getImageData(0, 0, 8, 8).data;

    // Converte para escala de cinza e calcula a média
    const gray: number[] = [];
    let sum = 0;
    for (let i = 0; i < imgData.length; i += 4) {
      const g = Math.floor(imgData[i] * 0.299 + imgData[i + 1] * 0.587 + imgData[i + 2] * 0.114);
      gray.push(g);
      sum += g;
    }
    const avg = sum / 64;

    // Gera 64 bits (1 se >= média, 0 se < média)
    let binary = '';
    for (const val of gray) {
      binary += val >= avg ? '1' : '0';
    }

    // Converte binário para hex de 16 caracteres
    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(binary.substring(i, i + 4), 2).toString(16);
    }
    return hex;
  } catch {
    return '0'.repeat(16);
  }
}

export function calculateHammingDistance(hashA: string, hashB: string): number {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 999;
  let dist = 0;
  for (let i = 0; i < hashA.length; i++) {
    const binA = parseInt(hashA[i], 16).toString(2).padStart(4, '0');
    const binB = parseInt(hashB[i], 16).toString(2).padStart(4, '0');
    for (let j = 0; j < 4; j++) {
      if (binA[j] !== binB[j]) dist++;
    }
  }
  return dist;
}

// 3. LIMPEZA & OTIMIZAÇÃO VETORIAL SVG (SVGO-Lightweight)
export function sanitizeAndOptimizeSvg(rawSvg: string): {
  cleanSvg: string;
  reactComponent: string;
  reductionPercentage: number;
} {
  const originalSize = rawSvg.length;
  let clean = rawSvg
    // Remove declarações XML e DOCTYPE
    .replace(/<\?xml.*?\?>/gi, '')
    .replace(/<!DOCTYPE.*?>/gi, '')
    // Remove comentários
    .replace(/<!--[\s\S]*?-->/g, '')
    // Remove metadados de softwares (Illustrator, Sketch, Figma, Inkscape)
    .replace(/xmlns:sketch=".*?"/gi, '')
    .replace(/sketch:type=".*?"/gi, '')
    .replace(/xmlns:inkscape=".*?"/gi, '')
    .replace(/inkscape:version=".*?"/gi, '')
    .replace(/xmlns:sodipodi=".*?"/gi, '')
    .replace(/<sodipodi:namedview[\s\S]*?\/>/gi, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
    .replace(/id="Layer_\d+"/gi, '')
    // Remove espaços em branco redundantes
    .replace(/\s+/g, ' ')
    .trim();

  // Garante a presença do viewBox se width/height existirem
  if (!clean.includes('viewBox=') && clean.includes('width=') && clean.includes('height=')) {
    const wMatch = clean.match(/width=["'](\d+)["']/);
    const hMatch = clean.match(/height=["'](\d+)["']/);
    if (wMatch && hMatch) {
      clean = clean.replace('<svg', `<svg viewBox="0 0 ${wMatch[1]} ${hMatch[1]}"`);
    }
  }

  // Gera componente React JSX formatado
  const jsxProps = clean
    .replace(/class=/g, 'className=')
    .replace(/fill-rule=/g, 'fillRule=')
    .replace(/clip-rule=/g, 'clipRule=')
    .replace(/stroke-width=/g, 'strokeWidth=')
    .replace(/stroke-linecap=/g, 'strokeLinecap=')
    .replace(/stroke-linejoin=/g, 'strokeLinejoin=')
    .replace(/stop-color=/g, 'stopColor=')
    .replace(/stop-opacity=/g, 'stopOpacity=');

  const reactComponent = `import React from 'react';\n\nexport const SvgIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (\n  ${jsxProps.replace('<svg', '<svg {...props}')}\n);`;

  const finalSize = clean.length;
  const reduction = Math.max(0, Math.round(((originalSize - finalSize) / originalSize) * 100));

  return {
    cleanSvg: clean,
    reactComponent,
    reductionPercentage: reduction,
  };
}

// 4. CONVERSOR DE CSS COMPUTADO PARA CLASSES TAILWIND CSS v4
export function convertComputedCssToTailwind(styles: Record<string, string>): string {
  const classes: string[] = [];

  // Display / Layout
  if (styles.display === 'flex') classes.push('flex');
  else if (styles.display === 'grid') classes.push('grid');
  else if (styles.display === 'inline-block') classes.push('inline-block');

  // Flex alignment
  if (styles.alignItems === 'center') classes.push('items-center');
  if (styles.justifyContent === 'center') classes.push('justify-center');
  if (styles.justifyContent === 'space-between') classes.push('justify-between');

  // Border radius
  const br = parseInt(styles.borderRadius || '0', 10);
  if (br >= 9999) classes.push('rounded-full');
  else if (br >= 16) classes.push('rounded-2xl');
  else if (br >= 12) classes.push('rounded-xl');
  else if (br >= 8) classes.push('rounded-lg');
  else if (br >= 4) classes.push('rounded-md');

  // Shadows
  if (styles.boxShadow && styles.boxShadow !== 'none') {
    if (styles.boxShadow.includes('25px') || styles.boxShadow.includes('30px')) classes.push('shadow-2xl');
    else if (styles.boxShadow.includes('15px')) classes.push('shadow-xl');
    else classes.push('shadow-md');
  }

  // Object fit
  if (styles.objectFit === 'cover') classes.push('object-cover');
  else if (styles.objectFit === 'contain') classes.push('object-contain');

  // Border
  if (styles.borderWidth && parseInt(styles.borderWidth, 10) > 0) {
    classes.push('border');
  }

  // Fallback se vazio
  if (classes.length === 0) {
    return 'w-full h-auto object-cover rounded-xl border border-neutral-800 shadow-md';
  }

  return classes.join(' ');
}

// 5. CONVERSÃO DE FORMATOS EM LOTE VIA CANVAS (Ex: WebP -> PNG/JPG)
export async function convertWebPToFormat(
  imgSrc: string,
  targetMime: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.95
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas context not available'));

      // Se convertendo para JPEG, desenha fundo branco para evitar canal alfa preto
      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.drawImage(img, 0, 0);

      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('Blob creation failed'));
        const dataUrl = canvas.toDataURL(targetMime, quality);
        resolve({ blob, dataUrl });
      }, targetMime, quality);
    };
    img.onerror = () => reject(new Error('Failed to load image for format conversion'));
    img.src = imgSrc;
  });
}

// 6. EXTRAÇÃO CROMÁTICA PRECISA (HEX & HSL)
/**
 * Extrai cores dominantes de um buffer de pixels RGBA com:
 * 1. Descarte de pixels transparentes (alpha < 40)
 * 2. Quantização cromática precisa (passo 24)
 * 3. Deduplicação por distância Euclidiana de cor (garante diversidade visual)
 */
export function extractColorsFromImageData(
  data: Uint8ClampedArray | number[],
  maxColors: number = 5
): { hex: string; hsl: string }[] {
  const colorMap = new Map<string, { count: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 40) continue; // Descarta pixels transparentes ou translúcidos (fundo transparente)

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Quantização por agrupamento de 24
    const qr = Math.min(255, Math.round(r / 24) * 24);
    const qg = Math.min(255, Math.round(g / 24) * 24);
    const qb = Math.min(255, Math.round(b / 24) * 24);
    const key = `${qr},${qg},${qb}`;

    const existing = colorMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      colorMap.set(key, { count: 1, r: qr, g: qg, b: qb });
    }
  }

  // Se não houver pixels opacos (ou imagem 100% transparente)
  if (colorMap.size === 0) {
    return [];
  }

  // Ordena por frequência decrescente
  const sorted = Array.from(colorMap.values()).sort((a, b) => b.count - a.count);

  // Seleciona cores visualmente distintas (distância RGB >= 36)
  const selected: { r: number; g: number; b: number }[] = [];
  for (const c of sorted) {
    const isTooClose = selected.some(s => {
      const dist = Math.sqrt((s.r - c.r) ** 2 + (s.g - c.g) ** 2 + (s.b - c.b) ** 2);
      return dist < 36;
    });

    if (!isTooClose) {
      selected.push(c);
      if (selected.length >= maxColors) break;
    }
  }

  // Se a regra de distância filtrou demais, completa com as próximas mais frequentes
  if (selected.length < Math.min(maxColors, sorted.length)) {
    for (const c of sorted) {
      if (!selected.includes(c)) {
        selected.push(c);
        if (selected.length >= maxColors) break;
      }
    }
  }

  return selected.map(({ r, g, b }) => {
    const hex = '#' + [r, g, b].map(x => Math.min(255, Math.max(0, x)).toString(16).padStart(2, '0')).join('');
    
    // Converte para HSL
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
        case gn: h = (bn - rn) / d + 2; break;
        case bn: h = (rn - gn) / d + 4; break;
      }
      h /= 6;
    }

    const hsl = `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
    return { hex, hsl };
  });
}

export function extractPaletteColors(img: HTMLImageElement): { hex: string; hsl: string }[] {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];

    ctx.drawImage(img, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    return extractColorsFromImageData(data, 5);
  } catch {
    return [];
  }
}

/**
 * Extrai a paleta de cores dominante real de qualquer URL ou base64 de imagem
 * Trata CORS, tainted canvas e SVG de forma assíncrona e resiliente
 */
export async function extractDominantColorsFromSrc(src: string): Promise<string[]> {
  if (!src) return [];

  // 1. Caso seja SVG em texto ou data URL SVG
  if (src.startsWith('data:image/svg+xml') || src.includes('<svg')) {
    try {
      const svgText = src.startsWith('data:image/svg+xml') 
        ? decodeURIComponent(src.split(',')[1] || '')
        : src;
      const hexMatches = svgText.match(/#[0-9a-fA-F]{3,6}\b/g);
      if (hexMatches && hexMatches.length > 0) {
        const unique = Array.from(new Set(hexMatches.map(h => h.toLowerCase()))).slice(0, 5);
        if (unique.length > 0) return unique;
      }
    } catch {}
  }

  // Função auxiliar para desenhar no canvas e extrair
  const loadViaImage = (url: string): Promise<string[]> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const colors = extractPaletteColors(img);
          resolve(colors.map(c => c.hex));
        } catch {
          resolve([]);
        }
      };
      img.onerror = () => resolve([]);
      img.src = url;
    });
  };

  // 2. Tenta carregar com crossOrigin anonymous
  const initialColors = await loadViaImage(src);
  if (initialColors.length > 0) {
    return initialColors;
  }

  // 3. Fallback contra CORS Tainted Canvas: busca como Blob e cria Object URL local
  try {
    const response = await fetch(src, { mode: 'cors' });
    if (response.ok) {
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        const blobColors = await loadViaImage(objectUrl);
        if (blobColors.length > 0) return blobColors;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
  } catch {}

  return [];
}

// ----------------------------------------------------
// 5. TRATATIVAS PROFISSIONAIS DE IMAGEM & CLASSIFICAÇÃO
// ----------------------------------------------------

/**
 * Classifica a resolução de uma mídia em faixas de mercado (4K, Full HD, HD, Standard, Ícone)
 */
export function detectResolutionTier(width?: number, height?: number): '4k' | 'fhd' | 'hd' | 'standard' | 'icon' {
  if (!width || !height) return 'standard';
  if (width <= 128 && height <= 128) return 'icon';
  const pixels = width * height;
  if (width >= 3840 || height >= 2160 || pixels >= 8000000) return '4k';
  if (width >= 1920 || height >= 1080 || pixels >= 2000000) return 'fhd';
  if (width >= 1280 || height >= 720 || pixels >= 900000) return 'hd';
  return 'standard';
}

/**
 * Classifica a orientação/proporção geométrica de uma mídia (Paisagem, Retrato, Quadrado)
 */
export function detectAspectCategory(width?: number, height?: number): 'landscape' | 'portrait' | 'square' {
  if (!width || !height || height === 0) return 'landscape';
  const ratio = width / height;
  if (ratio > 1.15) return 'landscape';
  if (ratio < 0.85) return 'portrait';
  return 'square';
}

/**
 * Mapeia uma cor HEX para a família cromática principal (para busca e filtros cromáticos)
 */
export function detectColorHue(hex: string): 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'light' | 'dark' {
  if (!hex) return 'dark';
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return 'dark';

  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2 / 255;

  if (lightness < 0.15) return 'dark';
  if (lightness > 0.88 && delta < 25) return 'light';
  if (delta < 20) return lightness > 0.5 ? 'light' : 'dark';

  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;

  if (hue >= 345 || hue < 15) return 'red';
  if (hue >= 15 && hue < 45) return 'orange';
  if (hue >= 45 && hue < 70) return 'yellow';
  if (hue >= 70 && hue < 165) return 'green';
  if (hue >= 165 && hue < 260) return 'blue';
  return 'purple';
}

/**
 * Carrega com segurança uma imagem HTML tratando CORS
 */
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      // Tenta fallback via Blob caso o crossOrigin simples falhe
      fetch(src, { mode: 'cors' })
        .then(res => res.blob())
        .then(blob => {
          const blobImg = new Image();
          const objUrl = URL.createObjectURL(blob);
          blobImg.onload = () => {
            URL.revokeObjectURL(objUrl);
            resolve(blobImg);
          };
          blobImg.onerror = (e) => {
            URL.revokeObjectURL(objUrl);
            reject(e);
          };
          blobImg.src = objUrl;
        })
        .catch(reject);
    };
    img.src = src;
  });
}

/**
 * Remove o fundo sólido de uma imagem (ex: fundo branco) transformando-o em PNG transparente
 * Utiliza distância de cor euclidiana com suavização de borda (antialiasing)
 */
export async function removeSolidBackground(
  src: string,
  targetColor: { r: number; g: number; b: number } = { r: 255, g: 255, b: 255 },
  tolerance: number = 42
): Promise<string> {
  const img = await loadImageElement(src);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível obter contexto 2D');

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;

  const targetR = targetColor.r;
  const targetG = targetColor.g;
  const targetB = targetColor.b;
  const tolSq = tolerance * tolerance;
  const smoothBand = 18;
  const smoothBandSq = (tolerance + smoothBand) * (tolerance + smoothBand);

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const a = d[i + 3];
    if (a === 0) continue;

    const dr = r - targetR;
    const dg = g - targetG;
    const db = b - targetB;
    const distSq = dr * dr + dg * dg + db * db;

    if (distSq <= tolSq) {
      d[i + 3] = 0; // Transparente total
    } else if (distSq < smoothBandSq) {
      // Transição suave nas bordas
      const factor = (Math.sqrt(distSq) - tolerance) / smoothBand;
      d[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Inverte um logotipo ou ícone escuro para silhueta branca pura com canal alfa preservado
 * Ideal para designers adaptando marcas para interfaces dark mode
 */
export async function invertLogoToWhite(src: string): Promise<string> {
  const img = await loadImageElement(src);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível obter contexto 2D');

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const a = d[i + 3];
    if (a === 0) continue;

    // Calcula a escuridão (0 = branco, 1 = preto)
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const opacity = (1 - luminance) * (a / 255);

    d[i] = 255;     // Red branco puro
    d[i + 1] = 255; // Green branco puro
    d[i + 2] = 255; // Blue branco puro
    d[i + 3] = Math.round(opacity * 255);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Gera um pacote completo de Favicons & App Icons para web e PWA
 * (16x16, 32x32, 180x180 Apple Touch, 192x192 Android, 512x512 PWA)
 */
export async function generateFaviconPack(src: string): Promise<{ name: string; size: number; dataUrl: string }[]> {
  const img = await loadImageElement(src);
  const sizes = [
    { name: 'favicon-16x16.png', size: 16 },
    { name: 'favicon-32x32.png', size: 32 },
    { name: 'apple-touch-icon-180x180.png', size: 180 },
    { name: 'android-chrome-192x192.png', size: 192 },
    { name: 'android-chrome-512x512.png', size: 512 },
  ];

  const results: { name: string; size: number; dataUrl: string }[] = [];

  for (const item of sizes) {
    const canvas = document.createElement('canvas');
    canvas.width = item.size;
    canvas.height = item.size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, item.size, item.size);
      results.push({
        name: item.name,
        size: item.size,
        dataUrl: canvas.toDataURL('image/png')
      });
    }
  }

  return results;
}

// ----------------------------------------------------
// 7. OSINT & PROVENIÊNCIA: GERADOR DE DORKS & BUSCAS BOOLEANAS
// ----------------------------------------------------

export interface OSINTDorkItem {
  label: string;
  query: string;
  engine: 'google' | 'twitter' | 'reddit' | 'wayback';
  url: string;
}

export function generateOSINTDorks(item: MediaItem): OSINTDorkItem[] {
  const dorks: OSINTDorkItem[] = [];
  const authorName = item.contextualData?.author?.name || '';
  const authorHandle = item.contextualData?.author?.handle?.replace(/^@/, '') || '';
  const caption = item.contextualData?.caption || item.title || item.alt || '';
  const cleanTitle = (item.title || item.alt || '').replace(/[^\w\sÀ-ÿ]/gi, ' ').trim();
  const sourceDomain = item.sourceDomain || '';

  // 1. Google Dork: Busca exata de trecho da legenda / título
  if (caption && caption.length > 8) {
    const snippet = caption.slice(0, 60).trim();
    const q = `"${snippet}"`;
    dorks.push({
      label: 'Frase Exata da Postagem',
      query: q,
      engine: 'google',
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    });
  }

  // 2. Google Dork: Autor + Palavra-chave
  if (authorName && cleanTitle) {
    const q = `"${authorName}" "${cleanTitle.slice(0, 35)}"`;
    dorks.push({
      label: 'Autor + Contexto',
      query: q,
      engine: 'google',
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    });
  }

  // 3. Twitter / X: Posts do Autor ou Menções
  if (authorHandle) {
    const q = `from:${authorHandle} ${cleanTitle.slice(0, 30)}`;
    dorks.push({
      label: 'X/Twitter do Autor',
      query: q,
      engine: 'twitter',
      url: `https://twitter.com/search?q=${encodeURIComponent(q)}&f=live`,
    });
  }

  // 4. Reddit: Discussões sobre a Imagem / Tema
  if (cleanTitle) {
    const q = `site:reddit.com "${cleanTitle.slice(0, 40)}"`;
    dorks.push({
      label: 'Reddit Discussões & Repercussão',
      query: q,
      engine: 'reddit',
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    });
  }

  // 5. Google Fact-Check & Desinformação
  if (cleanTitle) {
    const q = `"${cleanTitle.slice(0, 35)}" (factcheck OR checagem OR boato OR "fake news")`;
    dorks.push({
      label: 'Checagem de Fatos & Desinformação',
      query: q,
      engine: 'google',
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    });
  }

  // 6. Arquivo Histórico Wayback Machine
  const targetUrl = item.postUrl || item.sourceUrl || item.src;
  dorks.push({
    label: 'Consultar Snapshots (Wayback Machine)',
    query: targetUrl,
    engine: 'wayback',
    url: `https://web.archive.org/web/*/${encodeURIComponent(targetUrl)}`,
  });

  return dorks;
}

// ----------------------------------------------------
// 8. LEITOR EXIF IN-BROWSER & METADADOS FORENSES
// ----------------------------------------------------

export interface ParsedExifData {
  make?: string;
  model?: string;
  dateTime?: string;
  software?: string;
  width?: number;
  height?: number;
  gps?: {
    lat: number;
    lng: number;
    mapsUrl: string;
  };
}

export function parseExifFromBuffer(buffer: ArrayBuffer): ParsedExifData | null {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 4) return null;

    // Verifica assinatura JPEG (0xFFD8)
    if (view.getUint16(0, false) !== 0xFFD8) {
      return null;
    }

    let offset = 2;
    const length = view.byteLength;

    while (offset < length - 2) {
      const marker = view.getUint16(offset, false);
      offset += 2;

      // APP1 Marker (EXIF) = 0xFFE1
      if (marker === 0xFFE1) {
        const segLength = view.getUint16(offset, false);
        offset += 2;

        // Verifica cabeçalho "Exif\0\0"
        const exifHeader = String.fromCharCode(
          view.getUint8(offset),
          view.getUint8(offset + 1),
          view.getUint8(offset + 2),
          view.getUint8(offset + 3)
        );

        if (exifHeader === 'Exif') {
          const tiffStart = offset + 6;
          const isLittleEndian = view.getUint16(tiffStart, false) === 0x4949; // 'II'

          const result: ParsedExifData = {};

          // Lê primeiro IFD0
          const ifd0Offset = tiffStart + view.getUint32(tiffStart + 4, isLittleEndian);
          if (ifd0Offset < length - 2) {
            const numEntries = view.getUint16(ifd0Offset, isLittleEndian);
            let entryPtr = ifd0Offset + 2;

            for (let i = 0; i < numEntries; i++) {
              if (entryPtr + 12 > length) break;
              const tag = view.getUint16(entryPtr, isLittleEndian);
              const type = view.getUint16(entryPtr + 2, isLittleEndian);
              const count = view.getUint32(entryPtr + 4, isLittleEndian);

              // Helper para ler string ASCII
              const readAscii = (valOffset: number, len: number) => {
                let str = '';
                for (let c = 0; c < len; c++) {
                  const charCode = view.getUint8(valOffset + c);
                  if (charCode === 0) break;
                  str += String.fromCharCode(charCode);
                }
                return str.trim();
              };

              let valOffset = entryPtr + 8;
              if (count > 4) {
                valOffset = tiffStart + view.getUint32(entryPtr + 8, isLittleEndian);
              }

              if (tag === 0x010F) { // Make
                result.make = readAscii(valOffset, Math.min(count, 32));
              } else if (tag === 0x0110) { // Model
                result.model = readAscii(valOffset, Math.min(count, 32));
              } else if (tag === 0x0131) { // Software
                result.software = readAscii(valOffset, Math.min(count, 64));
              } else if (tag === 0x9003 || tag === 0x0132) { // DateTimeOriginal
                result.dateTime = readAscii(valOffset, Math.min(count, 32));
              }

              entryPtr += 12;
            }
          }

          return result;
        }

        offset += segLength - 2;
      } else if ((marker & 0xFF00) === 0xFF00 && marker !== 0xFFD8 && marker !== 0xFF00) {
        const segLength = view.getUint16(offset, false);
        offset += segLength;
      } else {
        break;
      }
    }

    return null;
  } catch {
    return null;
  }
}

// ----------------------------------------------------
// 9. ARQUIVOS HISTÓRICOS & PRESERVAÇÃO DE PROVAS
// ----------------------------------------------------

export function getWaybackSaveUrl(url: string): string {
  return `https://web.archive.org/save/${encodeURIComponent(url)}`;
}

export function getArchiveTodayUrl(url: string): string {
  return `https://archive.today/newest/${encodeURIComponent(url)}`;
}

// ----------------------------------------------------
// 10. PESQUISA REVERSA MULTI-MOTOR & PROPORÇÃO FORENSE
// ----------------------------------------------------

export function generateReverseSearchUrls(imageUrl: string) {
  const encoded = encodeURIComponent(imageUrl);
  return {
    googleLens: `https://lens.google.com/uploadbyurl?url=${encoded}`,
    tineye: `https://tineye.com/search?url=${encoded}&sort=crawl_date&order=asc`,
    bing: `https://www.bing.com/images/searchbyimage?cbir=sbi&imgurl=${encoded}`,
    yandex: `https://yandex.com/images/search?rpt=imageview&url=${encoded}`
  };
}

export function getAspectRatioCategory(width: number, height: number): string {
  if (!width || !height) return 'Indefinido';
  const ratio = width / height;

  if (Math.abs(ratio - 16 / 9) <= 0.05) return '16:9';
  if (Math.abs(ratio - 9 / 16) <= 0.05) return '9:16';
  if (Math.abs(ratio - 21 / 9) <= 0.1 || Math.abs(ratio - 64 / 27) <= 0.1) return '21:9';
  if (Math.abs(ratio - 4 / 3) <= 0.05) return '4:3';
  if (Math.abs(ratio - 3 / 4) <= 0.05) return '3:4';
  if (Math.abs(ratio - 4 / 5) <= 0.05) return '4:5';
  if (Math.abs(ratio - 1) <= 0.05) return '1:1';
  if (Math.abs(ratio - 16 / 10) <= 0.05) return '16:10';
  if (Math.abs(ratio - 17 / 9) <= 0.05) return '17:9';
  if (Math.abs(ratio - 1.91) <= 0.05) return '1.91:1';
  if (Math.abs(ratio - 2.40) <= 0.08) return '2.40:1';

  return ratio > 1.2 ? 'Widescreen Personalizado' : ratio < 0.8 ? 'Vertical Personalizado' : 'Quadrado Personalizado';
}


