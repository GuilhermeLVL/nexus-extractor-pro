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

// 6. EXTRAÇÃO CROMÁTICA HEX & HSL
export function extractPaletteColors(img: HTMLImageElement): { hex: string; hsl: string }[] {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 30;
    canvas.height = 30;
    const ctx = canvas.getContext('2d');
    if (!ctx) return defaultPalette();

    ctx.drawImage(img, 0, 0, 30, 30);
    const data = ctx.getImageData(0, 0, 30, 30).data;
    const colorMap: Record<string, number> = {};

    for (let i = 0; i < data.length; i += 16) {
      const r = Math.round(data[i] / 32) * 32;
      const g = Math.round(data[i + 1] / 32) * 32;
      const b = Math.round(data[i + 2] / 32) * 32;
      const key = `${r},${g},${b}`;
      colorMap[key] = (colorMap[key] || 0) + 1;
    }

    const sorted = Object.entries(colorMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return sorted.map(([rgbStr]) => {
      const [r, g, b] = rgbStr.split(',').map(Number);
      const hex = '#' + [r, g, b].map(x => Math.min(255, x).toString(16).padStart(2, '0')).join('');
      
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
  } catch {
    return defaultPalette();
  }
}

function defaultPalette() {
  return [
    { hex: '#0ea5e9', hsl: 'hsl(199, 89%, 48%)' },
    { hex: '#1e293b', hsl: 'hsl(217, 33%, 17%)' },
    { hex: '#64748b', hsl: 'hsl(215, 16%, 47%)' },
    { hex: '#f8fafc', hsl: 'hsl(210, 40%, 98%)' },
    { hex: '#0284c7', hsl: 'hsl(200, 98%, 39%)' },
  ];
}
