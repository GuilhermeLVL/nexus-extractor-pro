/**
 * Validacao da analise de imagem devolvida pelo modelo, antes de chegar a interface.
 *
 * Motivo (medido em 2026-09-23 com moondream via Ollama): modelos pequenos, mesmo com JSON
 * Schema, podem devolver JSON valido porem vazio ou ecoando o texto de instrucao
 * (tags = ["ate 8 tags"], legenda vazia). JSON valido nao e resultado valido: isso precisa
 * virar erro honesto, nunca uma "analise" exibida como se fosse da imagem.
 */

/** Trechos do prompt que, se aparecem na resposta, indicam eco da instrucao e nao analise. */
const INSTRUCTION_ECHOES = [
  /^at[eé] \d+ tags?$/i,
  /^#?hex\b/i,
  /^descri[cç][aã]o objetiva/i,
  /^categoria \(ex/i,
  /^objetos vis[ií]veis$/i,
  /^textos leg[ií]veis/i,
  /^prompt em ingl[eê]s$/i,
  /^(string|array|object|tag\d*|exemplo|example|placeholder|\.\.\.)$/i,
];

export const isInstructionEcho = (value: string) => INSTRUCTION_ECHOES.some((re) => re.test(value.trim()));

function cleanList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    const v = String(raw ?? '').trim();
    const key = v.toLowerCase();
    if (!v || v.length > 120 || isInstructionEcho(v) || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

const cleanText = (value: unknown, max = 600) => {
  const v = typeof value === 'string' ? value.trim() : '';
  return v && !isInstructionEcho(v) ? v.slice(0, max) : '';
};

export interface CleanAnalysis {
  caption: string;
  category: string;
  tags: string[];
  palette: string[];
  detectedObjects: string[];
  detectedText: string[];
  imageToPrompt?: { midjourney: string; flux: string };
}

export function sanitizeAnalysis(parsed: any): CleanAnalysis {
  const midjourney = cleanText(parsed?.imageToPrompt?.midjourney, 1200);
  const flux = cleanText(parsed?.imageToPrompt?.flux, 1500);
  return {
    caption: cleanText(parsed?.caption, 300),
    category: cleanText(parsed?.category, 60),
    tags: cleanList(parsed?.tags, 12),
    palette: cleanList(parsed?.palette, 8).filter((h) => /^#[0-9a-f]{6}$/i.test(h)),
    detectedObjects: cleanList(parsed?.detectedObjects, 20),
    detectedText: cleanList(parsed?.detectedText, 20),
    imageToPrompt: midjourney || flux ? { midjourney, flux } : undefined,
  };
}

/** Uma analise so e util se descreve a imagem: legenda ou ao menos uma tag/objeto real. */
export const isUsableAnalysis = (a: CleanAnalysis) => Boolean(a.caption) || a.tags.length > 0 || a.detectedObjects.length > 0;
