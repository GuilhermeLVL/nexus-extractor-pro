/**
 * Conversao de formato e verificacao de transparencia sobre BYTES ja obtidos
 * (openspec/changes/creator-and-dev-tools). Decodificar o blob com createImageBitmap evita o
 * canvas "tainted" de <img crossOrigin> em CDNs sem CORS.
 */

export type ConvertTarget = 'image/png' | 'image/jpeg';

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

/** Extensao de arquivo a partir do MIME real (vazio quando desconhecido). */
export function extensionForMime(mime: string | undefined | null): string {
  const clean = String(mime || '').split(';')[0].trim().toLowerCase();
  return EXT_BY_MIME[clean] || '';
}

/** Formatos que a opcao de lote converte (os demais sao mantidos como estao). */
export function isConvertibleModernFormat(mime: string | undefined | null): boolean {
  const clean = String(mime || '').split(';')[0].trim().toLowerCase();
  return clean === 'image/webp' || clean === 'image/avif';
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function canvasToBlob(canvas: AnyCanvas, type: string, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar o arquivo convertido'))), type, quality)
  );
}

/** Converte a imagem do blob para PNG/JPEG. JPEG recebe fundo branco (sem alfa preto). */
export async function convertBlobToFormat(blob: Blob, target: ConvertTarget, quality = 0.92): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = makeCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) throw new Error('Canvas 2D indisponivel');
    if (target === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    return await canvasToBlob(canvas, target, quality);
  } finally {
    bitmap.close?.();
  }
}

/**
 * Verifica nos pixels se a imagem tem transparencia (algum alfa < 255).
 * Amostra no maximo ~512x512 para nao travar com imagens grandes.
 */
export async function detectAlpha(blob: Blob): Promise<boolean> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = makeCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) throw new Error('Canvas 2D indisponivel');
    ctx.drawImage(bitmap, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 255) return true;
    }
    return false;
  } finally {
    bitmap.close?.();
  }
}
