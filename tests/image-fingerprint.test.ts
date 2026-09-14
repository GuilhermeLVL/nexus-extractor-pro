/**
 * Testes da impressao digital de imagem (pixels sinteticos, sem rede).
 * Execucao: npx tsx tests/image-fingerprint.test.ts
 */

import {
  toGrayscaleGrid,
  dctPHash,
  averageHash,
  hammingDistanceHex,
  sha256Hex,
  fingerprintFromPixels,
} from '../src/utils/imageFingerprint';
import { calculateSHA256 } from '../src/utils/forensicsAndProcessing';

let passed = 0;
let failed = 0;
const assert = (cond: boolean, name: string) => {
  if (cond) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}`);
    failed++;
  }
};

type Painter = (x: number, y: number) => [number, number, number, number];

function makeImage(w: number, h: number, paint: Painter): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = paint(x, y);
      data.set([r, g, b, a], (y * w + x) * 4);
    }
  }
  return data;
}

// Cena: gradiente diagonal com um quadrado escuro
const scene: Painter = (x, y) => {
  const inSquare = x > 20 && x < 60 && y > 30 && y < 70;
  const base = Math.round(((x + y) / 200) * 255);
  return inSquare ? [30, 30, 40, 255] : [base, 128, 255 - base, 255];
};

async function run() {
  console.log('\n[1] SHA-256 real (vetor conhecido)');
  const abc = new TextEncoder().encode('abc').buffer;
  assert(
    (await sha256Hex(abc)) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    'sha256("abc") confere com o vetor oficial'
  );
  assert(
    (await calculateSHA256('abc')) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    'calculateSHA256 usa SubtleCrypto real'
  );

  console.log('\n[2] Grade em cinza');
  const white = makeImage(10, 10, () => [255, 255, 255, 255]);
  assert(toGrayscaleGrid(white, 10, 10, 8).every((v) => Math.abs(v - 255) < 1e-9), 'imagem branca -> grade 255');
  const transparent = makeImage(10, 10, () => [0, 0, 0, 0]);
  assert(toGrayscaleGrid(transparent, 10, 10, 8).every((v) => v === 255), 'transparente composto sobre branco (nao vira preto)');
  let threw = false;
  try {
    toGrayscaleGrid(new Uint8ClampedArray(4), 10, 10, 8);
  } catch {
    threw = true;
  }
  assert(threw, 'dados insuficientes lancam erro (sem hash falso)');

  console.log('\n[3] pHash DCT: estabilidade e discriminacao');
  const W = 100;
  const H = 100;
  const original = makeImage(W, H, scene);
  const brighter = makeImage(W, H, (x, y) => {
    const [r, g, b, a] = scene(x, y);
    return [Math.min(255, r + 25), Math.min(255, g + 25), Math.min(255, b + 25), a];
  });
  const downscaled = makeImage(50, 50, (x, y) => scene(x * 2, y * 2));
  const noisy = makeImage(W, H, (x, y) => {
    const [r, g, b, a] = scene(x, y);
    const n = ((x * 7919 + y * 104729) % 21) - 10;
    return [r + n, g + n, b + n, a];
  });
  const different = makeImage(W, H, (x, y) => ((Math.floor(x / 10) + Math.floor(y / 10)) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));

  const hOrig = dctPHash(toGrayscaleGrid(original, W, H, 32));
  const hBright = dctPHash(toGrayscaleGrid(brighter, W, H, 32));
  const hDown = dctPHash(toGrayscaleGrid(downscaled, 50, 50, 32));
  const hNoisy = dctPHash(toGrayscaleGrid(noisy, W, H, 32));
  const hDiff = dctPHash(toGrayscaleGrid(different, W, H, 32));

  assert(/^[0-9a-f]{16}$/.test(hOrig), `pHash tem 16 hex (${hOrig})`);
  assert(hOrig !== '0000000000000000' && hOrig !== 'ffffffffffffffff', 'pHash nao degenerado');
  const dBright = hammingDistanceHex(hOrig, hBright);
  const dDown = hammingDistanceHex(hOrig, hDown);
  const dNoisy = hammingDistanceHex(hOrig, hNoisy);
  const dDiff = hammingDistanceHex(hOrig, hDiff);
  assert(dBright <= 5, `brilho +25: Hamming ${dBright} <= 5`);
  assert(dDown <= 5, `reducao 50%: Hamming ${dDown} <= 5`);
  assert(dNoisy <= 5, `ruido +-10: Hamming ${dNoisy} <= 5`);
  assert(dDiff >= 20, `imagem diferente: Hamming ${dDiff} >= 20`);

  console.log('\n[4] aHash e paleta');
  const aOrig = averageHash(toGrayscaleGrid(original, W, H, 8));
  assert(/^[0-9a-f]{16}$/.test(aOrig), `aHash tem 16 hex (${aOrig})`);
  const fp = fingerprintFromPixels(original, W, H);
  assert(fp.pHash === hOrig, 'fingerprintFromPixels reutiliza o mesmo pHash');
  assert(fp.palette.length > 0 && fp.palette.every((h) => /^#[0-9a-f]{6}$/.test(h)), `paleta real (${fp.palette.join(' ')})`);
  assert(fp.palette.some((h) => h === '#303030' || h === '#183030' || /^#(18|30)(18|30)(30|48)$/.test(h)), 'paleta contem o tom escuro do quadrado');

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
