/**
 * Legenda pareada para dataset de treino (LoRA/Flux/SD, SPEC RF-DEV-03): `imagem_01.jpg` +
 * `imagem_01.txt`. Usa SOMENTE dados reais da analise de IA do item (legenda, tags, objetos).
 * Sem analise, devolve null: nenhuma legenda generica ("high quality, 8k") e inventada.
 */
export interface LoraSource {
  caption?: string;
  tags?: string[];
  detectedObjects?: string[];
}

const clean = (t: string) => t.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

export function buildLoraCaption(ai: LoraSource | null | undefined, triggerWord?: string): string | null {
  if (!ai) return null;
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of [...(ai.tags || []), ...(ai.detectedObjects || [])]) {
    const tag = clean(String(raw)).replace(/,/g, ' ').toLowerCase();
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }
  const caption = ai.caption ? clean(ai.caption) : '';
  if (!caption && tags.length === 0) return null;
  const head = [triggerWord ? clean(triggerWord) : '', caption].filter(Boolean).join(', ');
  return [head, tags.join(', ')].filter(Boolean).join(', ');
}

/** Nome do .txt pareado: troca a extensao da imagem (mesmo nome-base, exigido pelos treinadores). */
export const pairedCaptionName = (imageName: string) => imageName.replace(/\.[a-z0-9]+$/i, '') + '.txt';
