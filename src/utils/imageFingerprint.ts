/**
 * Impressao digital de imagem calculada sobre os PIXELS e BYTES reais (nunca sobre a URL).
 *
 * - sha256: SHA-256 dos bytes do arquivo (SubtleCrypto). Sem SubtleCrypto: erro, nunca hash falso.
 * - pHash: hash perceptual DCT 64 bits (grade 32x32 em cinza, coeficientes 8x8 de baixa frequencia,
 *   limiar pela mediana excluindo o componente DC). Robusto a reescala/recompressao leve.
 * - aHash: average hash 8x8 (mais simples, mais sensivel).
 * - palette: cores dominantes quantizadas (extractColorsFromImageData).
 *
 * Funcoes puras (pixels -> hash) sao testaveis em Node; as de carregamento usam APIs do navegador.
 */

import { extractColorsFromImageData } from './forensicsAndProcessing';
import { apiUrl } from '../services/apiBase';

export interface ImageFingerprint {
  sha256: string;
  pHash: string;
  aHash: string;
  palette: string[];
  width: number;
  height: number;
  mimeType: string;
  byteLength: number;
  /** Como os bytes foram obtidos. */
  fetchedVia: 'direct' | 'proxy' | 'inline';
}

/** Converte RGBA em grade size x size de luminancia (media por area; alfa composto sobre branco). */
export function toGrayscaleGrid(
  data: ArrayLike<number>,
  width: number,
  height: number,
  size: number
): Float64Array {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    throw new Error('Dados de pixel invalidos para a dimensao informada');
  }
  const out = new Float64Array(size * size);
  for (let gy = 0; gy < size; gy++) {
    const y0 = Math.floor((gy * height) / size);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / size));
    for (let gx = 0; gx < size; gx++) {
      const x0 = Math.floor((gx * width) / size);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / size));
      let sum = 0;
      let count = 0;
      for (let y = y0; y < y1 && y < height; y++) {
        for (let x = x0; x < x1 && x < width; x++) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3] / 255;
          const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          sum += lum * alpha + 255 * (1 - alpha);
          count++;
        }
      }
      out[gy * size + gx] = count > 0 ? sum / count : 255;
    }
  }
  return out;
}

const bitsToHex = (bits: boolean[]): string => {
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    const nibble = (bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0);
    hex += nibble.toString(16);
  }
  return hex;
};

let cosTable: Float64Array | null = null;

/** pHash DCT de 64 bits a partir de uma grade 32x32 em cinza. */
export function dctPHash(gray32: ArrayLike<number>): string {
  const N = 32;
  const K = 8;
  if (gray32.length !== N * N) throw new Error('pHash requer grade 32x32');
  if (!cosTable) {
    cosTable = new Float64Array(K * N);
    for (let u = 0; u < K; u++) {
      for (let x = 0; x < N; x++) {
        cosTable[u * N + x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N));
      }
    }
  }
  const coeffs: number[] = [];
  for (let v = 0; v < K; v++) {
    for (let u = 0; u < K; u++) {
      let sum = 0;
      for (let y = 0; y < N; y++) {
        const cy = cosTable[v * N + y];
        const row = y * N;
        for (let x = 0; x < N; x++) {
          sum += gray32[row + x] * cosTable[u * N + x] * cy;
        }
      }
      coeffs.push(sum);
    }
  }
  const acOnly = coeffs.slice(1).sort((a, b) => a - b);
  const median = (acOnly[31] + acOnly[32]) / 2;
  return bitsToHex(coeffs.map((c) => c > median));
}

/** Average hash 8x8. */
export function averageHash(gray8: ArrayLike<number>): string {
  if (gray8.length !== 64) throw new Error('aHash requer grade 8x8');
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += gray8[i];
  const avg = sum / 64;
  return bitsToHex(Array.from({ length: 64 }, (_, i) => gray8[i] >= avg));
}

export function hammingDistanceHex(a: string, b: string): number {
  if (a.length !== b.length) throw new Error('Hashes com tamanhos diferentes');
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('SHA-256 indisponivel: SubtleCrypto nao suportado neste contexto');
  const digest = await subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Hashes e paleta a partir de pixels RGBA ja decodificados. */
export function fingerprintFromPixels(data: ArrayLike<number>, width: number, height: number) {
  const pHash = dctPHash(toGrayscaleGrid(data, width, height, 32));
  const aHash = averageHash(toGrayscaleGrid(data, width, height, 8));
  const palette = extractColorsFromImageData(Array.from(data), 5).map((c) => c.hex);
  return { pHash, aHash, palette };
}

/** Obtem os bytes da imagem: data:/blob: direto; http(s) direto e, se CORS bloquear, via proxy do servidor. */
export async function loadImageBlob(src: string): Promise<{ blob: Blob; fetchedVia: ImageFingerprint['fetchedVia'] }> {
  if (!src) throw new Error('URL da imagem vazia');
  if (src.startsWith('data:') || src.startsWith('blob:')) {
    const res = await fetch(src);
    return { blob: await res.blob(), fetchedVia: 'inline' };
  }
  if (!/^https?:\/\//i.test(src)) throw new Error('Esquema de URL nao suportado');
  try {
    const res = await fetch(src, { mode: 'cors', credentials: 'omit' });
    if (res.ok) return { blob: await res.blob(), fetchedVia: 'direct' };
  } catch {
    // CORS ou rede: tenta o proxy
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/proxy-media?url=${encodeURIComponent(src)}`));
  } catch (err: any) {
    throw new Error(`Imagem bloqueada por CORS e servidor Nexus inacessivel (${err?.message || 'rede'})`);
  }
  if (!res.ok) throw new Error(`Proxy de midia falhou: HTTP ${res.status}`);
  return { blob: await res.blob(), fetchedVia: 'proxy' };
}

/** Decodifica e calcula a impressao digital completa no navegador. */
export async function fingerprintImage(src: string, maxSide = 512): Promise<ImageFingerprint> {
  const { blob, fetchedVia } = await loadImageBlob(src);
  if (blob.type && !blob.type.startsWith('image/')) {
    throw new Error(`Conteudo nao e imagem (${blob.type})`);
  }
  const buffer = await blob.arrayBuffer();
  const sha256 = await sha256Hex(buffer);

  if (typeof createImageBitmap !== 'function') throw new Error('createImageBitmap indisponivel');
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas: OffscreenCanvas | HTMLCanvasElement =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = (canvas as any).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null;
    if (!ctx) throw new Error('Canvas 2D indisponivel');
    ctx.drawImage(bitmap, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    return {
      sha256,
      ...fingerprintFromPixels(data, w, h),
      width: bitmap.width,
      height: bitmap.height,
      mimeType: blob.type || 'desconhecido',
      byteLength: buffer.byteLength,
      fetchedVia,
    };
  } finally {
    bitmap.close?.();
  }
}
