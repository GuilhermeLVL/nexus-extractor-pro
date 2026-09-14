import { QuoteItem, ConceptParallel, CitationExport } from '../types';

const STOPWORDS = new Set([
  'de', 'a', 'o', 'que', 'e', 'do', 'da', 'em', 'um', 'para', 'com', 'nao', 'uma',
  'os', 'no', 'se', 'na', 'por', 'mais', 'as', 'dos', 'como', 'mas', 'ao', 'ele',
  'das', 'seu', 'sua', 'ou', 'quando', 'muito', 'nos', 'ja', 'eu', 'tambem', 'so',
  'pelo', 'pela', 'ate', 'isso', 'ela', 'entre', 'depois', 'sem', 'mesmo', 'aos',
  'the', 'of', 'and', 'to', 'in', 'is', 'you', 'that', 'it', 'he', 'was', 'for', 'on',
  'are', 'as', 'with', 'his', 'they', 'i', 'at', 'be', 'this', 'have', 'from', 'or'
]);

export function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));

  const freqMap: Record<string, number> = {};
  words.forEach(w => {
    freqMap[w] = (freqMap[w] || 0) + 1;
  });

  return Object.entries(freqMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([w]) => w);
}

const CANONICAL_PARALLELS: ConceptParallel[] = [
  {
    concept: 'A Brevidade e o Fluxo do Tempo',
    authors: ['Sêneca', 'Heráclito', 'Marco Aurélio', 'Machado de Assis'],
    summary: 'A angústia e a lucidez sobre a passagem inexorável do tempo, a finitude da vida e a urgência de viver o presente.',
    movement: 'Estoicismo / Heraclitianismo',
    similarityScore: 94
  },
  {
    concept: 'Liberdade, Vontade e Responsabilidade',
    authors: ['Jean-Paul Sartre', 'Epicteto', 'Baruch Espinosa', 'Albert Camus'],
    summary: 'A extensão da agência humana, o peso da escolha autônoma e o confronto entre o livre-arbítrio e o determinismo natural.',
    movement: 'Existencialismo / Racionalismo',
    similarityScore: 89
  },
  {
    concept: 'Destino, Sorte e Amor Fati',
    authors: ['Friedrich Nietzsche', 'Sêneca', 'Albert Camus', 'Arthur Schopenhauer'],
    summary: 'A atitude humana perante os eventos incontroláveis da existência: a aceitação heroica versus a resignação passiva.',
    movement: 'Vitalismo / Estoicismo Romano',
    similarityScore: 92
  }
];

export function findConceptParallels(quote: QuoteItem): ConceptParallel[] {
  const keywords = extractKeywords(`${quote.text} ${quote.context || ''} ${(quote.tags || []).join(' ')}`);

  const matches = CANONICAL_PARALLELS.filter(p => {
    const textLower = (p.concept + ' ' + p.summary + ' ' + p.authors.join(' ')).toLowerCase();
    return keywords.some(k => textLower.includes(k)) || p.authors.some(a => quote.author.toLowerCase().includes(a.toLowerCase()));
  });

  if (matches.length > 0) {
    return matches;
  }

  return [
    {
      concept: `Filosofia da Existência & Pensamento Crítico`,
      authors: [quote.author, 'Sócrates', 'Michel de Montaigne'],
      summary: `Reflexão conceitual sobre ${keywords.slice(0, 3).join(', ') || 'virtude e verdade'} na tradição do ${quote.context || 'humanismo ocidental'}.`,
      movement: quote.context || 'Filosofia Clássica',
      similarityScore: 78
    }
  ];
}

/**
 * Gera referências acadêmicas padronizadas (ABNT NBR 6023, APA, Chicago, BibTeX, Markdown)
 */
export function generateCitations(quote: QuoteItem, pageUrl?: string, pageTitle?: string): CitationExport {
  const sanitize = (str?: string) => (str || '').replace(/<[^>]*>?/gm, '').trim();

  const cleanAuthor = sanitize(quote.author);
  const cleanWork = sanitize(quote.work) || sanitize(pageTitle) || 'Registro de Conhecimento';
  const cleanText = sanitize(quote.text);
  const rawYear = quote.year ? String(quote.year).trim() : '';
  const yearDisplay = rawYear || `${new Date().getFullYear()}`;
  const abntYear = rawYear || '[s.d.]';

  const url = quote.wikiquoteUrl || pageUrl || 'https://pt.wikiquote.org';
  const accessDate = new Date();
  const monthsPt = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const formattedAccessDate = `${accessDate.getDate()} ${monthsPt[accessDate.getMonth()]} ${accessDate.getFullYear()}`;

  // Formatação de autoria (trata autor único como "Platão", múltiplos autores com vírgula ou nome composto)
  let abntAuthor = '';
  let apaAuthor = '';
  let chicagoAuthor = '';
  let bibtexAuthor = '';
  let bibKeyAuthor = 'ref';

  const cleanAscii = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

  if (cleanAuthor.includes(',')) {
    // Múltiplos autores separados por vírgula
    const authors = cleanAuthor.split(',').map(a => a.trim()).filter(Boolean);
    abntAuthor = authors.map(a => {
      const parts = a.split(' ');
      const last = parts[parts.length - 1].toUpperCase();
      const first = parts.slice(0, -1).join(' ');
      return first ? `${last}, ${first}` : last;
    }).join('; ');

    apaAuthor = authors.map(a => {
      const parts = a.split(' ');
      const last = parts[parts.length - 1];
      const first = parts.slice(0, -1).join(' ');
      return first ? `${last}, ${first.charAt(0)}.` : last;
    }).join(' & ');

    chicagoAuthor = cleanAuthor;
    bibtexAuthor = authors.join(' and ');
    bibKeyAuthor = cleanAscii(authors[0].split(' ').pop() || 'ref');
  } else {
    // Nomes clássicos da antiguidade com partículas toponímicas (ex: Heráclito de Éfeso, Tomás de Aquino)
    const isAncientToponymic = /^[A-ZÀ-ÿ][a-zà-ÿ]+\s+(de|da|do)\s+[A-ZÀ-ÿ][a-zà-ÿ]+$/i.test(cleanAuthor);

    if (isAncientToponymic) {
      abntAuthor = cleanAuthor.toUpperCase();
      apaAuthor = cleanAuthor;
      chicagoAuthor = cleanAuthor;
      bibtexAuthor = cleanAuthor;
      bibKeyAuthor = cleanAscii(cleanAuthor.split(' ')[0] || 'ref');
    } else {
      const authorParts = cleanAuthor.split(' ').filter(Boolean);
      if (authorParts.length <= 1) {
        // Nome único (ex: Platão, Aristóteles, Homero)
        const singleName = authorParts[0] || 'AUTOR';
        abntAuthor = singleName.toUpperCase();
        apaAuthor = singleName;
        chicagoAuthor = singleName;
        bibtexAuthor = singleName;
        bibKeyAuthor = cleanAscii(singleName);
      } else {
        const rawLast = authorParts[authorParts.length - 1];
        const lastName = rawLast.toUpperCase();
        const firstNames = authorParts.slice(0, -1).join(' ');
        abntAuthor = `${lastName}, ${firstNames}`;
        apaAuthor = `${rawLast}, ${firstNames.charAt(0) || 'A'}.`;
        chicagoAuthor = `${firstNames} ${rawLast}`;
        bibtexAuthor = `${lastName}, ${firstNames}`;
        bibKeyAuthor = cleanAscii(rawLast);
      }
    }
  }

  // 1. ABNT (NBR 6023)
  const abnt = `${abntAuthor}. ${cleanWork}. [S.l.], ${abntYear}. Citação: "${cleanText}". Disponível em: <${url}>. Acesso em: ${formattedAccessDate}.`;

  // 2. APA (7th Edition)
  const apa = `${apaAuthor} (${yearDisplay}). ${cleanWork}. Retirado de ${url}`;

  // 3. Chicago (Notes & Bibliography)
  const chicago = `${chicagoAuthor}, "${cleanText}", em ${cleanWork} (${yearDisplay}), acessado em ${formattedAccessDate}, ${url}.`;

  // 4. BibTeX
  const cleanYearDigits = rawYear.replace(/[^\d]/g, '') || String(new Date().getFullYear());
  const bibKey = `${bibKeyAuthor}${cleanYearDigits}`;
  const bibtex = `@misc{${bibKey},
  author       = {${bibtexAuthor}},
  title        = {${cleanWork}},
  howpublished = {\\url{${url}}},
  year         = {${yearDisplay}},
  note         = {Citação: "${cleanText}". Acessado em: ${formattedAccessDate}}
}`;

  // 5. Nota Markdown com WikiLinks para Obsidian / Notion
  const markdown = `> "${cleanText}"
> 
> — [[${cleanAuthor}]], *${cleanWork}* (${yearDisplay})

**Metadados Semânticos:**
- **Contexto / Escola:** #${(quote.context || 'Filosofia').replace(/\s+/g, '_')}
- **Fonte Canônica:** [Wikiquote / Web](${url})
- **Data de Captura:** ${accessDate.toISOString().split('T')[0]}
`;

  // 6. CSL-JSON (Citation Style Language - Padrão Zotero, Mendeley e Pandoc)
  const cslJsonObj = {
    id: bibKey,
    type: 'book',
    title: cleanWork,
    author: [
      {
        family: bibKeyAuthor.toUpperCase(),
        given: cleanAuthor.split(' ').slice(0, -1).join(' ') || cleanAuthor
      }
    ],
    issued: {
      'date-parts': [[parseInt(cleanYearDigits) || accessDate.getFullYear()]]
    },
    URL: url,
    note: `Citação: "${cleanText}"`
  };
  const cslJson = JSON.stringify(cslJsonObj, null, 2);

  return {
    abnt,
    apa,
    chicago,
    bibtex,
    markdown,
    cslJson
  };
}
