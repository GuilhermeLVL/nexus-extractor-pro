/**
 * Texto limpo a partir de HTML raspado, para trechos exibidos no dossie.
 *
 * Bug real (2026-09-23, pt.wikipedia.org): paginas Parsoid trazem atributos `data-mw` com
 * JSON que contem ">" sem escape; o `<[^>]+>` ingênuo parava no primeiro ">" e vazava
 * `[[Holoceno]] ... <br />{{periodo fossil...}}"},"image":{"wt":...` na tela. Aqui as tags
 * sao removidas respeitando valores de atributo entre aspas, e o que ainda parecer marcacao
 * (wikitext, JSON, tags escapadas) e descartado.
 */

const TAG_WITH_ATTRS = /<\/?[a-zA-Z][^\s/>]*(?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*\s*\/?>/g;
const BLOCKS = /<(script|style|nav|footer|header|svg|noscript|template)\b[\s\S]*?<\/\1>/gi;
const COMMENTS = /<!--[\s\S]*?-->/g;

const ENTITIES: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#39;': "'", '&nbsp;': ' ', '&apos;': "'" };

export function decodeEntities(text: string): string {
  return text
    .replace(/&(quot|amp|lt|gt|#39|nbsp|apos);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

/** Remove tags e blocos nao textuais de um trecho de HTML. */
export function htmlToText(html: string): string {
  return decodeEntities(html.replace(BLOCKS, ' ').replace(COMMENTS, ' ').replace(TAG_WITH_ATTRS, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Marcacao que nao e texto para leitura (wikitext, JSON, tags escapadas). */
export function looksLikeMarkup(text: string): boolean {
  return /\{\{|\}\}|\[\[|\]\]|"wt"\s*:|"[a-z_]+"\s*:\s*[{["]|<\/?[a-z][^>]*>|\{"|"\}/i.test(text);
}

/**
 * Trecho legivel: corta nas frases que contem marcacao e devolve ate `max` caracteres
 * de texto corrido. Devolve '' quando nao sobra texto util.
 */
export function readableExcerpt(textOrHtml: string, max = 300): string {
  const text = /<[a-z!/]/i.test(textOrHtml) ? htmlToText(textOrHtml) : decodeEntities(textOrHtml).replace(/\s+/g, ' ').trim();
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0 && !looksLikeMarkup(s));
  const out = sentences.join(' ').trim();
  if (out.length < 20) return '';
  return out.length > max ? `${out.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : out;
}
