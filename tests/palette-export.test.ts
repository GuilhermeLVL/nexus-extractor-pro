/** Paleta com HSL real e exportacao CSS/ASE (openspec/changes/creator-and-dev-tools). */
import { hexToHsl, paletteToAse, paletteToCssVariables, rgbToHsl } from '../src/utils/paletteExport';
import { extensionForMime, isConvertibleModernFormat } from '../src/utils/imageConvert';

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

console.log('\n[palette-export] HSL');
check('vermelho puro', hexToHsl('#ff0000') === 'hsl(0, 100%, 50%)', hexToHsl('#ff0000'));
check('branco', hexToHsl('#ffffff') === 'hsl(0, 0%, 100%)');
check('cinza zinc-800', hexToHsl('#27272a') === 'hsl(240, 4%, 16%)', hexToHsl('#27272a'));
check('hex curto #0f0', hexToHsl('#0f0') === 'hsl(120, 100%, 50%)');
check('rgbToHsl azul', rgbToHsl(0, 0, 255) === 'hsl(240, 100%, 50%)');
check('HSL nunca igual ao hex (bug do conta-gotas)', hexToHsl('#abcdef') !== '#abcdef');
let threw = false;
try {
  hexToHsl('nao-e-cor');
} catch {
  threw = true;
}
check('hex invalido lanca erro', threw);

console.log('\n[palette-export] CSS');
const css = paletteToCssVariables([{ hex: '#FF0000' }, { hex: '#00ff00' }]);
check('variaveis numeradas com hex minusculo', css.includes('--nexus-color-1: #ff0000;') && css.includes('--nexus-color-2: #00ff00;'), css);
check('bloco :root', css.startsWith(':root {'));

console.log('\n[palette-export] ASE');
const ase = paletteToAse([{ hex: '#ff0000' }, { hex: '#00ff00' }, { hex: '#0000ff', name: 'Azul' }]);
const view = new DataView(ase.buffer, ase.byteOffset, ase.byteLength);
check('assinatura ASEF', String.fromCharCode(ase[0], ase[1], ase[2], ase[3]) === 'ASEF');
check('versao 1.0', view.getUint16(4) === 1 && view.getUint16(6) === 0);
check('3 blocos', view.getUint32(8) === 3);
// primeiro bloco
let off = 12;
const type = view.getUint16(off);
const len = view.getUint32(off + 2);
const nameChars = view.getUint16(off + 6);
const name = Array.from({ length: nameChars - 1 }, (_, i) => String.fromCharCode(view.getUint16(off + 8 + i * 2))).join('');
const modelOff = off + 8 + nameChars * 2;
const model = String.fromCharCode(ase[modelOff], ase[modelOff + 1], ase[modelOff + 2], ase[modelOff + 3]);
const red = view.getFloat32(modelOff + 4);
const green = view.getFloat32(modelOff + 8);
check('bloco de cor tipo 0x0001', type === 1);
check('nome UTF-16 do bloco', name === '#FF0000', name);
check('modelo RGB', model === 'RGB ');
check('canais em float 0..1', red === 1 && green === 0);
// Bloco "#FF0000": 8 caracteres com terminador -> tamanho 2 + 16 + 4 + 12 + 2 = 36 (+6 de cabecalho)
check('tamanho do primeiro bloco (36 bytes de conteudo)', len === 36, String(len));
// Terceiro bloco comeca apos dois blocos de 42 bytes
off = 12 + 42 + 42;
const thirdChars = view.getUint16(off + 6);
const thirdName = Array.from({ length: thirdChars - 1 }, (_, i) => String.fromCharCode(view.getUint16(off + 8 + i * 2))).join('');
check('nome personalizado preservado no terceiro bloco', thirdName === 'Azul', thirdName);
check('azul em float no terceiro bloco', view.getFloat32(off + 8 + thirdChars * 2 + 4 + 8) === 1);
// 12 (cabecalho) + 42 + 42 + 36 ("Azul": 5 caracteres -> 2 + 10 + 4 + 12 + 2 = 30, +6)
check('arquivo com 132 bytes', ase.length === 132, String(ase.length));

console.log('\n[palette-export] MIME');
check('extensao de webp', extensionForMime('image/webp') === 'webp');
check('extensao de jpeg com parametros', extensionForMime('image/jpeg; charset=binary') === 'jpg');
check('mime desconhecido -> vazio', extensionForMime('application/x-foo') === '');
check('webp e avif sao convertiveis', isConvertibleModernFormat('image/webp') && isConvertibleModernFormat('image/avif'));
check('png nao e convertido', !isConvertibleModernFormat('image/png'));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
