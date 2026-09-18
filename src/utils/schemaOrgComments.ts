/**
 * Extração de comentários estruturados via Schema.org JSON-LD (`Comment`/`DiscussionForumPosting`,
 * schema.org/Comment, schema.org/DiscussionForumPosting) — relatório 02 §7: mais confiável que o
 * regex de classe CSS (`comment-body`/`comment-text`) porque não depende de convenção de nome de
 * classe do site; cobre fóruns (Discourse/XenForo) e alguns sites de notícia que publicam esse
 * vocabulário. Cobertura é parcial por natureza: a maioria das redes sociais (Reddit à parte, via
 * API própria) não publica esse markup — por isso isto é usado como PRIMEIRA tentativa, com o
 * fallback de regex de classe CSS existente continuando quando isto não encontra nada.
 */

export interface SchemaOrgComment {
  author: string;
  text: string;
  timestamp?: string;
  upvotes?: number;
}

const MAX_TEXT_LENGTH = 500;
const MIN_TEXT_LENGTH = 3;

function extractText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim();
  return undefined;
}

function extractAuthorName(author: unknown): string {
  if (typeof author === 'string') return author.trim();
  if (author && typeof author === 'object') {
    const name = (author as any).name;
    if (typeof name === 'string') return name.trim();
  }
  return 'não identificado';
}

function extractUpvotes(node: any): number | undefined {
  const stat = node?.interactionStatistic;
  const stats = Array.isArray(stat) ? stat : stat ? [stat] : [];
  for (const s of stats) {
    if (s?.interactionType === 'https://schema.org/LikeAction' || /LikeAction|UpvoteAction/i.test(String(s?.interactionType || ''))) {
      const count = Number(s?.userInteractionCount);
      if (Number.isFinite(count)) return count;
    }
  }
  const direct = Number(node?.upvoteCount);
  return Number.isFinite(direct) ? direct : undefined;
}

/** Converte um nó `@type: "Comment"` (ou compatível) num comentário, ou `undefined` se não tiver texto util. */
function nodeToComment(node: any): SchemaOrgComment | undefined {
  if (!node || typeof node !== 'object') return undefined;
  const text = extractText(node.text) ?? extractText(node.description) ?? extractText(node.commentText);
  if (!text || text.length < MIN_TEXT_LENGTH) return undefined;
  return {
    author: extractAuthorName(node.author ?? node.creator),
    text: text.slice(0, MAX_TEXT_LENGTH),
    timestamp: extractText(node.dateCreated) ?? extractText(node.datePublished),
    upvotes: extractUpvotes(node),
  };
}

/** Junta o(s) valor(es) de uma propriedade que pode ser um item unico ou um array. */
function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Percorre um item de JSON-LD (ja parseado) procurando comentarios em `comment`/`comments`
 * (propriedade padrao de `DiscussionForumPosting`/`Article`) e, recursivamente, em `@graph`.
 */
function collectFromJsonLdItem(item: any, out: SchemaOrgComment[], limit: number): void {
  if (!item || typeof item !== 'object' || out.length >= limit) return;

  for (const graphItem of toArray(item['@graph'])) {
    collectFromJsonLdItem(graphItem, out, limit);
  }

  const commentNodes = [...toArray(item.comment), ...toArray(item.comments)];
  for (const node of commentNodes) {
    if (out.length >= limit) break;
    const comment = nodeToComment(node);
    if (comment) out.push(comment);
  }
}

/**
 * Extrai comentarios de blocos `<script type="application/ld+json">` no HTML. Retorna lista vazia
 * (nao lanca) quando nao ha JSON-LD, o JSON-LD e invalido, ou nenhum item tem `comment`/`comments`
 * com texto.
 */
export function extractSchemaOrgComments(html: string, limit = 10): SchemaOrgComment[] {
  const out: SchemaOrgComment[] = [];
  const jsonLdRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = jsonLdRegex.exec(html)) !== null && out.length < limit) {
    try {
      const parsed = JSON.parse(match[1]);
      for (const item of toArray(parsed)) {
        collectFromJsonLdItem(item, out, limit);
        if (out.length >= limit) break;
      }
    } catch {
      // JSON-LD mal formado: ignora este bloco, tenta o proximo
    }
  }
  return out.slice(0, limit);
}
