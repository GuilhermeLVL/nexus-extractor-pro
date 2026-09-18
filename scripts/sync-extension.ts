/**
 * Sincroniza artefatos auxiliares da extensao Chrome (pasta `extension/`).
 *
 * `extension/` e a fonte da verdade da extensao. Este script NAO compila o dock
 * (isso e feito por `vite build --config vite.extension.config.ts`, que o script
 * `build:extension` executa antes) e NAO sobrescreve popup/estilos/README.
 *
 * Responsabilidades:
 *  1. Copiar node_modules/jszip/dist/jszip.min.js para extension/jszip.min.js.
 *  2. Gerar icones PNG reais (16/48/128) a partir do desenho de icons/icon128.svg,
 *     com um encoder PNG minimo (zlib + CRC32) e anti-aliasing por supersampling.
 *  3. Avisar se arquivos referenciados pelo manifest estiverem ausentes.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const extensionDir = path.join(rootDir, 'extension');
const iconsDir = path.join(extensionDir, 'icons');

fs.mkdirSync(iconsDir, { recursive: true });

// ---------------------------------------------------------------------------
// 1. JSZip
// ---------------------------------------------------------------------------
const jszipSource = path.join(rootDir, 'node_modules', 'jszip', 'dist', 'jszip.min.js');
if (fs.existsSync(jszipSource)) {
  fs.copyFileSync(jszipSource, path.join(extensionDir, 'jszip.min.js'));
  console.log('[sync-extension] jszip.min.js copiado.');
} else {
  console.warn('[sync-extension] AVISO: node_modules/jszip/dist/jszip.min.js nao encontrado.');
}

// ---------------------------------------------------------------------------
// 1b. Arquivos ".mjs" do ONNX Runtime Web (glue code do WASM)
//
// O onnxruntime-web (usado por @huggingface/transformers em visionWorker.ts/semanticSearch.ts)
// referencia seu arquivo ".mjs" companheiro do ".wasm" via uma string montada em runtime
// (env.backends.onnx.wasm.wasmPaths + o nome do arquivo), não via um import()/new URL() estático
// que o Vite conseguiria detectar — por isso ele nunca entra automaticamente no bundle. Sem
// copiar aqui, o carregamento falha com "Failed to fetch dynamically imported module".
const ortAssetsDir = path.join(rootDir, 'node_modules', 'onnxruntime-web', 'dist');
const assetsOutDir = path.join(extensionDir, 'assets');
if (fs.existsSync(ortAssetsDir)) {
  fs.mkdirSync(assetsOutDir, { recursive: true });
  const ortFiles = fs
    .readdirSync(ortAssetsDir)
    .filter((f) => f.startsWith('ort-wasm-simd-threaded') && f.endsWith('.mjs'));
  for (const f of ortFiles) {
    fs.copyFileSync(path.join(ortAssetsDir, f), path.join(assetsOutDir, f));
  }
  console.log(`[sync-extension] ${ortFiles.length} arquivo(s) .mjs do onnxruntime-web copiado(s) para assets/.`);
} else {
  console.warn('[sync-extension] AVISO: node_modules/onnxruntime-web/dist nao encontrado (rode npm install).');
}

// ---------------------------------------------------------------------------
// 1c. WASM + worker do @contentauth/c2pa-web (verificacao de proveniencia C2PA no dossie)
//
// Mesmo motivo do onnxruntime-web acima: c2paVerification.ts monta as URLs desses dois
// arquivos em runtime via chrome.runtime.getURL(), entao o Vite nao os detecta estaticamente.
// ---------------------------------------------------------------------------
const c2paPkgDir = path.join(rootDir, 'node_modules', '@contentauth', 'c2pa-web', 'dist');
const c2paWasmSrc = path.join(c2paPkgDir, 'resources', 'c2pa_bg.wasm');
const c2paWorkerSrc = path.join(c2paPkgDir, 'c2pa_worker.js');
if (fs.existsSync(c2paWasmSrc) && fs.existsSync(c2paWorkerSrc)) {
  fs.mkdirSync(assetsOutDir, { recursive: true });
  fs.copyFileSync(c2paWasmSrc, path.join(assetsOutDir, 'c2pa_bg.wasm'));
  fs.copyFileSync(c2paWorkerSrc, path.join(assetsOutDir, 'c2pa_worker.js'));
  console.log('[sync-extension] c2pa_bg.wasm e c2pa_worker.js copiados para assets/.');
} else {
  console.warn('[sync-extension] AVISO: node_modules/@contentauth/c2pa-web/dist nao encontrado (rode npm install).');
}

// ---------------------------------------------------------------------------
// 2. PNG encoder minimo
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([len, typeAndData, crc]);
}

/** Codifica pixels RGBA (8 bits por canal) como PNG. */
function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filtro None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 3. Desenho do icone (espelha extension/icons/icon128.svg, viewBox 0 0 128 128)
//    rect rx=28 #09090b; borda #27272a (x=2 w=124 rx=26 stroke 2);
//    hexagono branco; circulo central #09090b r=10.
// ---------------------------------------------------------------------------
type RGB = readonly [number, number, number];
const BG: RGB = [0x09, 0x09, 0x0b];
const BORDER: RGB = [0x27, 0x27, 0x2a];
const WHITE: RGB = [0xff, 0xff, 0xff];

function inRoundRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

const HEXAGON: ReadonlyArray<readonly [number, number]> = [
  [40, 48], [64, 34], [88, 48], [88, 80], [64, 94], [40, 80],
];

function inConvexPolygon(x: number, y: number, pts: ReadonlyArray<readonly [number, number]>): boolean {
  let sign = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (cross !== 0) {
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
  }
  return true;
}

/** Cor do icone em coordenadas do viewBox, ou null se transparente. */
function sampleIcon(x: number, y: number): RGB | null {
  if (!inRoundRect(x, y, 0, 0, 128, 128, 28)) return null;
  let color: RGB = BG;
  if (inRoundRect(x, y, 1, 1, 127, 127, 27) && !inRoundRect(x, y, 3, 3, 125, 125, 25)) color = BORDER;
  if (inConvexPolygon(x, y, HEXAGON)) color = WHITE;
  const dx = x - 64;
  const dy = y - 64;
  if (dx * dx + dy * dy <= 100) color = BG;
  return color;
}

function renderIcon(size: number): Uint8Array {
  const ss = size <= 16 ? 8 : 4; // supersampling por eixo
  const scale = 128 / size;
  const out = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, covered = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = sampleIcon((px + (sx + 0.5) / ss) * scale, (py + (sy + 0.5) / ss) * scale);
          if (c) {
            r += c[0]; g += c[1]; b += c[2];
            covered++;
          }
        }
      }
      const i = (py * size + px) * 4;
      if (covered > 0) {
        out[i] = Math.round(r / covered);
        out[i + 1] = Math.round(g / covered);
        out[i + 2] = Math.round(b / covered);
        out[i + 3] = Math.round((covered / (ss * ss)) * 255);
      }
    }
  }
  return out;
}

for (const size of [16, 48, 128]) {
  const file = path.join(iconsDir, `icon${size}.png`);
  const png = encodePng(size, size, renderIcon(size));
  fs.writeFileSync(file, png);
  const check = fs.readFileSync(file);
  console.log(
    `[sync-extension] icons/icon${size}.png: ${check.length} bytes, IHDR ${check.readUInt32BE(16)}x${check.readUInt32BE(20)}`,
  );
}

// ---------------------------------------------------------------------------
// 4. Verificacao dos arquivos referenciados pelo manifest
// ---------------------------------------------------------------------------
const required = [
  'manifest.json', 'background.js', 'content.js', 'jszip.min.js', 'styles.css',
  'popup.html', 'popup.js', 'dock.html', 'mediaUrlRules.js', 'videoControls.js', 'searchResultLinks.js',
  'offscreen.html', 'offscreen.js',
  'assets/dock.js', 'assets/dock.css',
];
const missing = required.filter((f) => !fs.existsSync(path.join(extensionDir, f)));
if (missing.length > 0) {
  console.warn(`[sync-extension] AVISO: arquivos ausentes em extension/: ${missing.join(', ')}`);
  console.warn('[sync-extension] Rode "npm run build:extension" para gerar o dock.');
  process.exitCode = 1;
} else {
  console.log('[sync-extension] extension/ completa e pronta para "Carregar sem compactacao".');
}
