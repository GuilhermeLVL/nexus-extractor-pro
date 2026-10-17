/**
 * Arvore de comentarios estruturada (SPEC RF-SRC-03): autor, timestamp UTC, votos e
 * aninhamento preservados, exportavel em Markdown ou JSON.
 *
 * A lista continua plana (ordem de leitura, pre-ordem) com `parentId`/`depth`, para nao
 * quebrar quem ja consome `comments` como lista; a arvore e montada na exportacao.
 */
import type { RawScrapedComment } from '../types';

export interface CommentNode extends RawScrapedComment {
  replies: CommentNode[];
}

const REMOVED = new Set(['[deleted]', '[removed]']);

/**
 * Percorre o JSON de comentarios do Reddit (`/comments/<id>.json`) em pre-ordem.
 * Itens `kind: "more"` (respostas nao carregadas) sao ignorados; comentarios removidos
 * nao entram, mas suas respostas sim (ficam ligadas ao ancestral visivel mais proximo).
 */
export function flattenRedditComments(
  children: any[],
  opts: { maxTotal?: number; maxDepth?: number; subreddit?: string; textLimit?: number } = {}
): RawScrapedComment[] {
  const { maxTotal = 40, maxDepth = 4, subreddit = '?', textLimit = 1000 } = opts;
  const out: RawScrapedComment[] = [];
  const walk = (nodes: any[], parentId: string | undefined, depth: number) => {
    for (const child of nodes || []) {
      if (out.length >= maxTotal) return;
      if (child?.kind !== 't1') continue;
      const c = child.data || {};
      const visible = typeof c.body === 'string' && !REMOVED.has(c.body.trim());
      const id = `reddit-${c.id}`;
      if (visible) {
        out.push({
          id,
          author: c.author && c.author !== '[deleted]' ? c.author : 'desconhecido',
          text: c.body.slice(0, textLimit),
          upvotes: typeof c.score === 'number' ? c.score : undefined,
          timestamp: c.created_utc ? new Date(c.created_utc * 1000).toISOString() : undefined,
          platform: `Reddit (r/${subreddit})`,
          parentId,
          depth,
        });
      }
      const replies = c.replies?.data?.children;
      if (Array.isArray(replies) && depth + 1 <= maxDepth) {
        walk(replies, visible ? id : parentId, visible ? depth + 1 : depth);
      }
    }
  };
  walk(children, undefined, 0);
  return out;
}

/** Monta a arvore a partir da lista plana (pais ausentes viram raiz). */
export function buildCommentTree(flat: RawScrapedComment[]): CommentNode[] {
  const byId = new Map<string, CommentNode>();
  flat.forEach((c) => byId.set(c.id, { ...c, replies: [] }));
  const roots: CommentNode[] = [];
  for (const c of flat) {
    const node = byId.get(c.id)!;
    const parent = c.parentId ? byId.get(c.parentId) : undefined;
    if (parent) parent.replies.push(node);
    else roots.push(node);
  }
  return roots;
}

export interface CommentSourceMeta {
  url: string;
  title?: string;
  domain?: string;
  comments: RawScrapedComment[];
}

export function commentsToJson(source: CommentSourceMeta, exportedAt = new Date()): string {
  return JSON.stringify(
    {
      source: { url: source.url, title: source.title || '', domain: source.domain || '' },
      exportedAt: exportedAt.toISOString(),
      commentCount: source.comments.length,
      comments: buildCommentTree(source.comments),
    },
    null,
    2
  );
}

const oneLine = (t: string) => t.replace(/\s*\n\s*/g, ' ').trim();

export function commentsToMarkdown(source: CommentSourceMeta, exportedAt = new Date()): string {
  const lines = [
    `# Comentários — ${oneLine(source.title || source.url)}`,
    '',
    `- Fonte: ${source.url}`,
    `- Exportado em: ${exportedAt.toISOString()} (UTC)`,
    `- Comentários: ${source.comments.length}`,
    '',
  ];
  const render = (nodes: CommentNode[], level: number) => {
    for (const n of nodes) {
      const meta = [n.timestamp ? `${n.timestamp}` : '', typeof n.upvotes === 'number' ? `${n.upvotes} votos` : '']
        .filter(Boolean)
        .join(' · ');
      lines.push(`${'  '.repeat(level)}- **${oneLine(n.author || 'desconhecido')}**${meta ? ` (${meta})` : ''}: ${oneLine(n.text)}`);
      render(n.replies, level + 1);
    }
  };
  render(buildCommentTree(source.comments), 0);
  return lines.join('\n') + '\n';
}
