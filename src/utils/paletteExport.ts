/**
 * Paleta: HSL real a partir do hex e exportacao em variaveis CSS e Adobe Swatch Exchange (.ase)
 * (openspec/changes/creator-and-dev-tools). Sem dependencias.
 *
 * Formato ASE 1.0: "ASEF", versao 1.0 (uint16 BE x2), numero de blocos (uint32 BE); cada bloco de
 * cor = tipo 0x0001 (uint16), tamanho (uint32), nome (uint16 com contagem de caracteres UTF-16 incluindo
 * o terminador + UTF-16BE), modelo "RGB " (4 bytes ASCII), 3 float32 BE em 0..1, tipo de cor (uint16, 2 = normal).
 */

export interface PaletteColor {
  hex: string;
  name?: string;
}

function parseHex(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`Cor hex invalida: ${hex}`);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHsl(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function hexToHsl(hex: string): string {
  const [r, g, b] = parseHex(hex);
  return rgbToHsl(r, g, b);
}

export function paletteToCssVariables(colors: PaletteColor[], prefix = 'nexus-color'): string {
  const lines = colors.map((c, i) => `  --${prefix}-${i + 1}: ${c.hex.toLowerCase()}; /* ${hexToHsl(c.hex)} */`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}

export function paletteToAse(colors: PaletteColor[]): Uint8Array {
  const blocks = colors.map((color, index) => {
    const name = color.name || color.hex.toUpperCase() || `Cor ${index + 1}`;
    const nameChars = name.length + 1; // inclui o terminador nulo
    const [r, g, b] = parseHex(color.hex);
    const blockLength = 2 + nameChars * 2 + 4 + 12 + 2;
    const buffer = new ArrayBuffer(2 + 4 + blockLength);
    const view = new DataView(buffer);
    let offset = 0;
    view.setUint16(offset, 0x0001);
    offset += 2;
    view.setUint32(offset, blockLength);
    offset += 4;
    view.setUint16(offset, nameChars);
    offset += 2;
    for (let i = 0; i < name.length; i++) {
      view.setUint16(offset, name.charCodeAt(i));
      offset += 2;
    }
    view.setUint16(offset, 0);
    offset += 2;
    'RGB '.split('').forEach((ch) => {
      view.setUint8(offset, ch.charCodeAt(0));
      offset += 1;
    });
    [r, g, b].forEach((channel) => {
      view.setFloat32(offset, channel / 255);
      offset += 4;
    });
    view.setUint16(offset, 2);
    return new Uint8Array(buffer);
  });

  const header = new ArrayBuffer(12);
  const hv = new DataView(header);
  'ASEF'.split('').forEach((ch, i) => hv.setUint8(i, ch.charCodeAt(0)));
  hv.setUint16(4, 1);
  hv.setUint16(6, 0);
  hv.setUint32(8, blocks.length);

  const total = 12 + blocks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  out.set(new Uint8Array(header), 0);
  let cursor = 12;
  for (const block of blocks) {
    out.set(block, cursor);
    cursor += block.length;
  }
  return out;
}
