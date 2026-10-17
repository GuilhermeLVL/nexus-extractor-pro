/**
 * Titulo legivel de uma midia para cabecalhos (Lightbox, Inspector). Ordem: titulo, alt,
 * legenda capturada da pagina, nome do arquivo limpo ("250px-Siamese_cat.jpg" -> "Siamese cat").
 * So cai em "Midia sem titulo" quando nada disso existe.
 */
export interface TitledMedia {
  title?: string;
  alt?: string;
  src?: string;
  contextualData?: { caption?: string } | null;
}

export function fileNameTitle(src?: string): string {
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) return '';
  let name = '';
  try {
    name = decodeURIComponent(new URL(src, 'https://x.invalid').pathname.split('/').filter(Boolean).pop() || '');
  } catch {
    return '';
  }
  const cleaned = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/^\d+px-/i, '')
    .replace(/[_+]+/g, ' ')
    .replace(/[-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Nomes que sao so hash/numero nao ajudam ninguem
  if (cleaned.length < 3 || /^[0-9a-f\s]{8,}$/i.test(cleaned) || !/[a-zà-ú]{3}/i.test(cleaned)) return '';
  return cleaned.length > 80 ? `${cleaned.slice(0, 79)}…` : cleaned;
}

export function displayTitleOf(item: TitledMedia): string {
  return (
    item.title?.trim() ||
    item.alt?.trim() ||
    item.contextualData?.caption?.trim().slice(0, 120) ||
    fileNameTitle(item.src) ||
    'Mídia sem título'
  );
}
