import type { AppearanceMatchType, DateConfidenceLevel } from '../../types/dossier';

/**
 * Rotulos exibidos para o usuario. Cada rotulo diz de onde a informacao veio e o que ela
 * NAO prova (audit/research/01-pesquisa-validada-2026-09-14.md §3 e §4).
 */
export const DATE_CONFIDENCE_LABELS: Record<DateConfidenceLevel, string> = {
  verified_archive: 'Arquivo do próprio ativo no Internet Archive (existia nesta data)',
  archive_page_snapshot: 'Arquivo da página no Internet Archive (não prova que o ativo já estava nela)',
  declared_metadata: 'Data de publicação declarada pela página (Schema.org/OpenGraph)',
  server_reported_modified: 'Última modificação informada pelo servidor (não é data de publicação)',
  verified_metadata: 'Metadado da página',
  serp_estimate: 'Estimativa do buscador',
  commons_upload: 'Enviado ao Wikimedia Commons (prova o envio deste arquivo, não a criação da imagem)',
  indeterminate: 'Sem data comprovável',
};

export const APPEARANCE_SOURCE_LABELS: Record<string, string> = {
  wikimedia_commons: 'Wikimedia Commons',
  google_lens: 'Google Lens via SerpApi',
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
  exact_image: 'Mesmo arquivo (hash idêntico)',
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
