import { ConceptParallel, QuoteItem, CitationExport } from '../types';

// Stopwords em português e inglês para extração léxica limpa
const STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'por', 'pela', 'pelo', 'pelos', 'pelas', 'para',
  'pra', 'pro', 'com', 'sem', 'sob', 'sobre', 'que', 'se', 'mas', 'ou', 'e', 'ao',
  'aos', 'à', 'às', 'como', 'quando', 'onde', 'porque', 'porquê', 'qual', 'quem',
  'meu', 'minha', 'seu', 'sua', 'nosso', 'nossa', 'dele', 'dela', 'eles', 'elas',
  'este', 'esta', 'isto', 'esse', 'essa', 'isso', 'aquele', 'aquela', 'aquilo',
  'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'by', 'for', 'with', 'about',
  'to', 'from', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'up', 'down'
]);

// Mapeamento de paralelos filosóficos canônicos
const CONCEPT_PARALLELS_MAP: Record<string, ConceptParallel> = {
  'tempo': {
    concept: 'A Brevidade e o Fluxo do Tempo',
    description: 'A angústia e a lucidez sobre a passagem inexorável do tempo, a finitude da vida e o aproveitamento do presente.',
    primaryAuthor: 'Sêneca',
    parallelAuthors: [
      {
        author: 'Heráclito',
        school: 'Pré-Socrático',
        relationType: 'influencer',
        context: 'O fluxo perpétuo (Panta Rhei): não nos banhamos duas vezes no mesmo rio.'
      },
      {
        author: 'Marco Aurélio',
        school: 'Estoicismo',
        relationType: 'contemporary',
        context: 'A morte como processo natural da matéria; não tema o tempo, viva o presente.'
      },
      {
        author: 'Machado de Assis',
        school: 'Realismo Brasileiro',
        relationType: 'counterpoint',
        context: 'O tempo que corrói todas as vaidades humanas; as memórias de um defunto autor.'
      },
      {
        author: 'Henri Bergson',
        school: 'Filosofia da Intuição',
        relationType: 'lineage',
        context: 'A duração real (durée) vivida contra o tempo mecânico dos relógios.'
      }
    ],
    relatedQuotes: [
      'Não é que tenhamos pouco tempo, é que perdemos muito. (Sêneca)',
      'Tudo passa, nada dura. (Heráclito)',
      'O tempo é um rio, uma torrente violenta de acontecimentos. (Marco Aurélio)'
    ]
  },
  'liberdade': {
    concept: 'Liberdade, Vontade e Responsabilidade',
    description: 'A extensão da agência humana, o peso da escolha e a relação entre livre-arbítrio e determinismo.',
    primaryAuthor: 'Jean-Paul Sartre',
    parallelAuthors: [
      {
        author: 'Epicteto',
        school: 'Estoicismo',
        relationType: 'influencer',
        context: 'A liberdade interior que nem mesmo as correntes de um tirano podem aprisionar.'
      },
      {
        author: 'Baruch Espinosa',
        school: 'Racionalismo',
        relationType: 'counterpoint',
        context: 'O homem se crê livre porque tem consciência de seus desejos, mas ignora as causas que o determinam.'
      },
      {
        author: 'Albert Camus',
        school: 'Absurdismo',
        relationType: 'contemporary',
        context: 'A liberdade do homem absurdo: viver o presente com lucidez e revolta.'
      }
    ],
    relatedQuotes: [
      'O homem está condenado a ser livre. (Sartre)',
      'Apenas o educado é livre. (Epicteto)',
      'A verdadeira liberdade é o entendimento da necessidade. (Espinosa)'
    ]
  },
  'destino': {
    concept: 'Destino, Sorte e Amor Fati',
    description: 'A atitude humana perante os eventos incontroláveis da existência: aceitação heroica versus resignação passiva.',
    primaryAuthor: 'Friedrich Nietzsche',
    parallelAuthors: [
      {
        author: 'Sêneca',
        school: 'Estoicismo',
        relationType: 'influencer',
        context: 'Os fados conduzem quem consente e arrastam quem resiste.'
      },
      {
        author: 'Arthur Schopenhauer',
        school: 'Pessimismo Filosófico',
        relationType: 'influencer',
        context: 'O destino como manifestação cega da Vontade cósmica.'
      },
      {
        author: 'Albert Camus',
        school: 'Absurdismo',
        relationType: 'lineage',
        context: 'É preciso imaginar Sísifo feliz com o seu fardo.'
      }
    ],
    relatedQuotes: [
      'Amor Fati: não queira que nada seja diferente. (Nietzsche)',
      'A sorte favorece a mente preparada. (Sêneca)'
    ]
  }
};

/**
 * Extrai palavras-chave do texto usando TF e remoção de stopwords
 */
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

/**
 * Identifica paralelos conceituais para a citação
 */
export function findConceptParallels(quote: QuoteItem): ConceptParallel {
  const keywords = extractKeywords(`${quote.text} ${quote.schoolOrMovement || ''} ${(quote.tags || []).join(' ')}`);

  // Verifica se alguma palavra-chave bate com nossos conceitos fundamentais
  for (const key of Object.keys(CONCEPT_PARALLELS_MAP)) {
    if (keywords.includes(key) || quote.text.toLowerCase().includes(key)) {
      return CONCEPT_PARALLELS_MAP[key];
    }
  }

  // Fallback dinâmico personalizado
  return {
    concept: `Filosofia da Existência & Pensamento de ${quote.author}`,
    description: `Reflexão conceitual sobre ${keywords.slice(0, 3).join(', ')} e seus desdobramentos na tradição do ${quote.schoolOrMovement || 'pensamento crítico'}.`,
    primaryAuthor: quote.author,
    parallelAuthors: [
      {
        author: 'Sócrates / Platão',
        school: 'Filosofia Clássica',
        relationType: 'influencer',
        context: 'O exame constante da vida e a busca pelos fundamentos da verdade moral.'
      },
      {
        author: 'Michel de Montaigne',
        school: 'Humanismo Renascentista',
        relationType: 'counterpoint',
        context: 'A dúvida cética e o ensaio pessoal como metodologia de autoconhecimento.'
      },
      {
        author: 'Sêneca',
        school: 'Estoicismo',
        relationType: 'contemporary',
        context: 'A serenidade interior diante das perturbações do mundo externo.'
      }
    ],
    relatedQuotes: [
      `"${quote.text.slice(0, 60)}..." — ${quote.author}`,
      'A vida sem reflexão não vale a pena ser vivida. (Sócrates)'
    ]
  };
}

/**
 * Gera referências acadêmicas estruturadas (ABNT, APA, Chicago, BibTeX, Markdown)
 */
export function generateCitations(quote: QuoteItem, pageUrl?: string, pageTitle?: string): CitationExport {
  const authorParts = quote.author.split(' ');
  const lastName = authorParts[authorParts.length - 1].toUpperCase();
  const firstNames = authorParts.slice(0, -1).join(' ');
  const year = quote.yearOrEra || `${new Date().getFullYear()}`;
  const work = quote.work || 'Citação Web';
  const url = quote.sourceUrl || pageUrl || 'https://pt.wikiquote.org';
  const accessDate = new Date();
  const monthsPt = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const formattedAccessDate = `${accessDate.getDate()} ${monthsPt[accessDate.getMonth()]} ${accessDate.getFullYear()}`;

  // 1. ABNT (NBR 6023)
  const abnt = `${lastName}, ${firstNames}. ${work}. [S.l.], ${year}. Citação: "${quote.text}". Disponível em: <${url}>. Acesso em: ${formattedAccessDate}.`;

  // 2. APA (7th Edition)
  const apa = `${lastName}, ${firstNames.charAt(0)}. (${year}). ${work}. Retirado de ${url}`;

  // 3. Chicago (Notes & Bibliography)
  const chicago = `${firstNames} ${authorParts[authorParts.length - 1]}, "${quote.text}", em ${work} (${year}), acessado em ${formattedAccessDate}, ${url}.`;

  // 4. BibTeX
  const bibKey = `${lastName.toLowerCase()}${year.replace(/[^\d]/g, '') || 'web'}`;
  const bibtex = `@misc{${bibKey},
  author       = {${lastName}, ${firstNames}},
  title        = {${work}},
  howpublished = {\\url{${url}}},
  year         = {${year}},
  note         = {Citação: "${quote.text}". Acessado em: ${formattedAccessDate}}
}`;

  // 5. Nota Markdown com WikiLinks para Obsidian / Logseq
  const markdown = `> "${quote.text}"
> 
> — [[${quote.author}]], *${work}* (${year})

**Metadados Semânticos:**
- **Corrente / Escola:** #${(quote.schoolOrMovement || 'Filosofia').replace(/\s+/g, '_')}
- **Confiabilidade:** \`${quote.status.toUpperCase()}\`
- **Fonte Canônica:** [Acessar Registro](${url})
- **Data de Captura:** ${accessDate.toISOString().split('T')[0]}
`;

  return {
    abnt,
    apa,
    chicago,
    bibtex,
    markdown
  };
}
