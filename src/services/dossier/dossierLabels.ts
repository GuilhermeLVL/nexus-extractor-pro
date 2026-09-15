import type { AppearanceMatchType, DateConfidenceLevel } from '../../types/dossier';

/**
 * Rotulos exibidos para o usuario. Cada rotulo diz de onde a informacao veio e o que ela
 * NAO prova (audit/research/01-pesquisa-validada-2026-09-14.md §3 e §4).
 * Nomes e textos seguem docs/GLOSSARIO-UX.md (openspec/changes/ux-phase2-language-icons).
 */
export const DATE_CONFIDENCE_LABELS: Record<DateConfidenceLevel, string> = {
  verified_archive: 'Cópia do próprio arquivo no Internet Archive (o arquivo existia nesta data)',
  archive_page_snapshot: 'Cópia da página no Internet Archive (não prova que a mídia já estava nela)',
  declared_metadata: 'Data de publicação declarada pela própria página',
  server_reported_modified: 'Última modificação informada pelo servidor (não é data de publicação)',
  verified_metadata: 'Dado declarado pela página',
  serp_estimate: 'Estimativa do buscador',
  commons_upload: 'Enviado ao Wikimedia Commons (prova o envio deste arquivo, não a criação da imagem)',
  indeterminate: 'Sem data comprovável',
};

export const APPEARANCE_SOURCE_LABELS: Record<string, string> = {
  wikimedia_commons: 'Wikimedia Commons',
  google_lens: 'Google Lens (SerpApi)',
  google_vision: 'Google Cloud Vision',
  user_provided: 'Informada pelo usuário',
  found_via_google_lens: 'Encontrada no Google Lens pelo usuário',
  found_via_tineye: 'Encontrada no TinEye pelo usuário',
  found_via_yandex: 'Encontrada no Yandex pelo usuário',
  found_via_bing: 'Encontrada no Bing pelo usuário',
  found_via_baidu: 'Encontrada no Baidu pelo usuário',
  found_via_lenso: 'Encontrada no Lenso pelo usuário',
  source_page: 'Página da captura',
};

export const appearanceSourceLabel = (source?: string): string =>
  (source && APPEARANCE_SOURCE_LABELS[source]) || '';

export const MATCH_TYPE_LABELS: Record<AppearanceMatchType, string> = {
  source_page: 'Página de onde a mídia foi capturada (não é aparição externa)',
  full_match: 'Correspondência total segundo o buscador (pode ser cópia redimensionada)',
  exact_image: 'Mesmo arquivo (impressão digital idêntica)',
  partial_crop: 'Correspondência parcial (recorte ou versão editada)',
  visually_similar: 'Visualmente semelhante',
  exact_quote: 'Trecho de texto idêntico',
  keyframe_match: 'Quadro de vídeo correspondente',
  mention: 'Menção',
};

export const dateConfidenceLabel = (level?: string): string =>
  (level && (DATE_CONFIDENCE_LABELS as Record<string, string>)[level]) || level || 'Sem data comprovável';

export const matchTypeLabel = (type?: string): string =>
  (type && (MATCH_TYPE_LABELS as Record<string, string>)[type]) || type || 'Desconhecido';

/** Aparicoes externas: exclui a pagina de captura, que e contexto e nao resultado de busca. */
export const isExternalAppearance = (app: { matchType?: string }): boolean => app.matchType !== 'source_page';

/** Transforma um valor interno ("needs_review", "wayback-asset") em texto legivel de reserva. */
const humanizeKey = (key: string): string => {
  const text = key.replace(/[_-]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Desconhecido';
};

const lookup = (labels: Record<string, string>, key: string | undefined, fallback: string): string =>
  (key && labels[key]) || (key ? humanizeKey(key) : fallback);

/** Nome legivel de cada fonte/campo que aparece nas limitacoes do dossie. */
export const LIMITATION_LABELS: Record<string, string> = {
  google_vision: 'Google Cloud Vision',
  google_lens: 'Google Lens (SerpApi)',
  wikimedia_commons: 'Wikimedia Commons',
  wikimedia_commons_usage: 'Wikimedia Commons (artigos)',
  wayback_asset: 'Internet Archive',
  enrichment_limit: 'Limite de consulta',
  ai: 'IA',
  server: 'Servidor do Nexus',
  knowledge: 'Wikipedia',
  comments: 'Comentários',
  sentiment: 'Sentimento',
  audience: 'Público',
  provenance: 'Origem',
  phash: 'Impressão digital visual',
  palette: 'Paleta de cores',
  sha256: 'Impressão digital do arquivo',
};

export const limitationLabel = (field?: string): string => lookup(LIMITATION_LABELS, field, 'Fonte');

/** Mensagem exibida quando o servico local do Nexus (servidor de desenvolvimento) nao responde. */
export const SERVICE_OFFLINE_MESSAGE =
  'O serviço de investigação do Nexus não está disponível. Veja como ativar em Detalhes técnicos.';

export interface UserFacingReason {
  /** Frase simples para a tela principal. */
  text: string;
  /** Motivo tecnico original, para exibir em "Detalhes técnicos" (ausente quando o texto nao foi alterado). */
  technical?: string;
}

const COMMAND_RE = /\bnpm run \w+|\bnpx \S+|\bpnpm \S+|\byarn \S+/i;
const ENV_VAR_RE = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b|\.env(?:\.local)?\b/;

/**
 * Remove do texto principal nomes de variaveis de ambiente (GOOGLE_VISION_API_KEY, SERPAPI_KEY, .env.local)
 * e comandos de terminal (npm run dev), trocando por uma frase simples. O motivo original fica em `technical`.
 */
export function limitationReasonForUser(reason?: string | null): UserFacingReason {
  const original = (reason || '').trim();
  if (!original) return { text: 'Motivo não informado' };
  if (COMMAND_RE.test(original)) return { text: SERVICE_OFFLINE_MESSAGE, technical: original };
  if (ENV_VAR_RE.test(original)) {
    const text = /n[aã]o (est[aá] )?configurad/i.test(original) ? 'não configurado' : 'serviço indisponível';
    return { text, technical: original };
  }
  return { text: original };
}

/** Nivel de resumo (valor interno SummaryLevel). */
export const SUMMARY_LEVEL_LABELS: Record<string, string> = {
  'one-sentence': 'Uma frase',
  'key-points': 'Pontos principais',
  executive: 'Executivo',
  technical: 'Técnico',
};
export const summaryLevelLabel = (level?: string): string => lookup(SUMMARY_LEVEL_LABELS, level, 'Resumo');

/** Situacao do dossie (valor interno DossierStatus). */
export const DOSSIER_STATUS_LABELS: Record<string, string> = {
  draft: 'Rascunho',
  processing: 'Processando',
  ready: 'Pronto',
  'needs-review': 'Precisa de revisão',
  error: 'Erro',
};
export const dossierStatusLabel = (status?: string): string => lookup(DOSSIER_STATUS_LABELS, status, 'Rascunho');

/** Qualidade da fonte capturada. */
export const SOURCE_QUALITY_LABELS: Record<string, string> = {
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
  unknown: 'Desconhecida',
};
export const sourceQualityLabel = (quality?: string): string => lookup(SOURCE_QUALITY_LABELS, quality, 'Desconhecida');

/** Tipo de entidade extraida pela IA. */
export const ENTITY_TYPE_LABELS: Record<string, string> = {
  person: 'Pessoa',
  organization: 'Organização',
  location: 'Lugar',
  place: 'Lugar',
  date: 'Data',
  technology: 'Tecnologia',
  product: 'Produto',
  value: 'Valor',
  event: 'Evento',
};
export const entityTypeLabel = (type?: string): string => lookup(ENTITY_TYPE_LABELS, type, 'Outro');

/** Disponibilidade da IA (valor interno AIAvailability). */
export const AI_AVAILABILITY_LABELS: Record<string, string> = {
  available: 'Disponível',
  downloadable: 'Disponível para baixar',
  downloading: 'Baixando',
  unavailable: 'Indisponível',
  unsupported: 'Não suportada',
  error: 'Erro',
};
export const aiAvailabilityLabel = (availability?: string): string => lookup(AI_AVAILABILITY_LABELS, availability, 'Indisponível');

/** Metodo de captura (valor interno CaptureMethod). */
export const CAPTURE_METHOD_LABELS: Record<string, string> = {
  selection: 'Seleção',
  'main-content': 'Conteúdo principal',
  dom: 'Página inteira',
};
export const captureMethodLabel = (method?: string): string => lookup(CAPTURE_METHOD_LABELS, method, 'Desconhecido');
