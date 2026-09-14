import { QuoteItem } from '../types';

// Base offline canônica para respostas instantâneas e resiliência offline
const CANONICAL_QUOTES_DATABASE: QuoteItem[] = [
  {
    id: 'canon-1',
    text: 'A sorte é o que acontece quando a preparação encontra a oportunidade.',
    author: 'Sêneca (Lucius Annaeus Seneca)',
    work: 'Epístolas Morais a Lucílio',
    year: 'c. 65 d.C.',
    context: 'Estoicismo Romano',
    tags: ['sorte', 'preparação', 'oportunidade', 'destino', 'virtude'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/S%C3%AAneca',
  },
  {
    id: 'canon-2',
    text: 'Sofremos mais frequentemente na imaginação do que na realidade.',
    author: 'Sêneca (Lucius Annaeus Seneca)',
    work: 'Cartas de um Estóico (Epístola XIII)',
    year: 'c. 64 d.C.',
    context: 'Estoicismo Romano',
    tags: ['medo', 'ansiedade', 'imaginação', 'realidade', 'mente'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/S%C3%AAneca',
  },
  {
    id: 'canon-3',
    text: 'A felicidade da sua vida depende da qualidade dos seus pensamentos.',
    author: 'Marco Aurélio',
    work: 'Meditações (Livro IV)',
    year: 'c. 170-180 d.C.',
    context: 'Estoicismo Imperial',
    tags: ['pensamento', 'felicidade', 'mente', 'disciplina'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Marco_Aur%C3%A9lio',
  },
  {
    id: 'canon-4',
    text: 'Não nos afetam as coisas que acontecem, mas sim a opinião que temos sobre elas.',
    author: 'Epicteto',
    work: 'Enchiridion (Manual de Epicteto)',
    year: 'c. 125 d.C.',
    context: 'Estoicismo Antigo',
    tags: ['percepção', 'julgamento', 'controle', 'liberdade'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Epicteto',
  },
  {
    id: 'canon-5',
    text: 'Aquele que tem uma razão para viver pode suportar quase qualquer como.',
    author: 'Friedrich Nietzsche',
    work: 'Crepúsculo dos Ídolos (Máximas e Flechas)',
    year: '1889',
    context: 'Vitalismo / Filosofia da Vontade',
    tags: ['propósito', 'vontade', 'sofrimento', 'resiliência', 'vida'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Friedrich_Nietzsche',
  },
  {
    id: 'canon-6',
    text: 'Amor Fati: não desejar que nada seja diferente, nem para a frente, nem para trás, nem em toda a eternidade.',
    author: 'Friedrich Nietzsche',
    work: 'Ecce Homo',
    year: '1888',
    context: 'Vitalismo / Perspectivismo',
    tags: ['amor fati', 'destino', 'aceitação', 'afirmação da vida'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Friedrich_Nietzsche',
  },
  {
    id: 'canon-7',
    text: 'A vida sem reflexão não vale a pena ser vivida.',
    author: 'Sócrates (Platão)',
    work: 'Apologia de Sócrates (38a)',
    year: '399 a.C.',
    context: 'Filosofia Clássica Grega',
    tags: ['exame', 'autoconhecimento', 'razão', 'verdade'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/S%C3%B3crates',
  },
  {
    id: 'canon-8',
    text: 'O homem está condenado a ser livre; porque, uma vez lançado no mundo, ele é responsável por tudo o que faz.',
    author: 'Jean-Paul Sartre',
    work: 'O Existencialismo é um Humanismo',
    year: '1946',
    context: 'Existencialismo Francês',
    tags: ['liberdade', 'responsabilidade', 'existência', 'escolha'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Jean-Paul_Sartre',
  },
  {
    id: 'canon-9',
    text: 'No meio do inverno, aprendi finalmente que havia dentro de mim um verão invencível.',
    author: 'Albert Camus',
    work: 'O Verão (Retorno a Tipasa)',
    year: '1954',
    context: 'Absurdismo / Existencialismo',
    tags: ['esperança', 'resiliência', 'superação', 'absurdo'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Albert_Camus',
  },
  {
    id: 'canon-10',
    text: 'Ao vencedor, as batatas!',
    author: 'Machado de Assis',
    work: 'Quincas Borba (Humanitismo)',
    year: '1891',
    context: 'Realismo Brasileiro / Ironia Cética',
    tags: ['sobrevivência', 'sociedade', 'ironia', 'humanitismo', 'brasil'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Machado_de_Assis',
  },
  {
    id: 'canon-11',
    text: 'Penso, logo existo (Cogito, ergo sum).',
    author: 'René Descartes',
    work: 'Discurso sobre o Método',
    year: '1637',
    context: 'Racionalismo Moderno',
    tags: ['dúvida metódica', 'razão', 'consciência', 'certeza'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Ren%C3%A9_Descartes',
  },
  {
    id: 'canon-12',
    text: 'Tudo flui, nada permanece igual; ninguém pode banhar-se duas vezes no mesmo rio.',
    author: 'Heráclito de Éfeso',
    work: 'Fragmentos',
    year: 'c. 500 a.C.',
    context: 'Filosofia Pré-Socrática / Devir',
    tags: ['mudança', 'tempo', 'devir', 'natureza', 'fluxo'],
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/Her%C3%A1clito',
  }
];

const normalizeText = (text: string): string => {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Consulta a MediaWiki API pública da Wikiquote (em PT ou EN) sem autenticação
 */
async function fetchWikiquoteApi(query: string, lang: 'pt' | 'en' = 'pt'): Promise<QuoteItem[]> {
  try {
    const endpoint = `https://${lang}.wikiquote.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&utf8=&format=json&origin=*`;

    const res = await fetch(endpoint, {
      headers: {
        'Accept': 'application/json',
      }
    });

    if (!res.ok) {
      throw new Error(`Wikiquote respondeu HTTP ${res.status}`);
    }
    const data = await res.json();
    const searchResults = data?.query?.search || [];

    const results: QuoteItem[] = [];

    for (const item of searchResults.slice(0, 5)) {
      const snippetClean = (item.snippet || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .trim();

      if (snippetClean.length > 15) {
        results.push({
          id: `wq-${lang}-${item.pageid}`,
          text: snippetClean,
          // A busca devolve a PAGINA onde o trecho aparece (tema ou autor), nao o autor da citacao.
          // Antes o titulo da pagina virava autor ("Malicia", "Deus") (B10).
          author: 'Autor não identificado',
          work: `Wikiquote (${lang.toUpperCase()}), página "${item.title}"`,
          year: 's.d.',
          context: `Trecho encontrado na página "${item.title}"; confira a autoria na fonte`,
          wikiquoteUrl: `https://${lang}.wikiquote.org/?curid=${item.pageid}`,
          tags: [item.title.toLowerCase(), 'wikiquote'],
        });
      }
    }

    return results;
  } catch (err) {
    console.warn('[Wikiquote] Falha ao consultar API MediaWiki:', err);
    const detail = err instanceof Error ? err.message : String(err);
    throw new QuoteSearchError(`Não foi possível consultar a Wikiquote (${detail}).`);
  }
}

/** Erro de rede/servidor ao consultar fontes remotas de citações. */
export class QuoteSearchError extends Error {
  /** Resultados locais que ainda puderam ser encontrados antes da falha remota. */
  partialResults: QuoteItem[];

  constructor(message: string, partialResults: QuoteItem[] = []) {
    super(message);
    this.name = 'QuoteSearchError';
    this.partialResults = partialResults;
  }
}

/**
 * Pesquisa citações combinando banco canônico e Wikiquote.
 * Retorna [] quando nada corresponde (não devolve o acervo como se fosse resultado).
 * Lança QuoteSearchError (com partialResults locais) se a consulta remota falhar.
 */
export async function searchQuotes(query: string): Promise<QuoteItem[]> {
  if (!query || query.trim().length === 0) {
    return CANONICAL_QUOTES_DATABASE.slice(0, 8);
  }

  const normalizedQuery = normalizeText(query);
  const queryTokens = normalizedQuery.split(' ').filter(t => t.length > 2);

  const localMatches = CANONICAL_QUOTES_DATABASE.filter(item => {
    const itemNorm = normalizeText(`${item.text} ${item.author} ${item.work || ''} ${item.context || ''} ${(item.tags || []).join(' ')}`);
    return queryTokens.some(token => itemNorm.includes(token));
  }).sort((a, b) => {
    const aCount = queryTokens.filter(t => normalizeText(a.text + a.author).includes(t)).length;
    const bCount = queryTokens.filter(t => normalizeText(b.text + b.author).includes(t)).length;
    return bCount - aCount;
  });

  if (localMatches.length >= 3) {
    return localMatches;
  }

  let remoteMatches: QuoteItem[];
  try {
    remoteMatches = await fetchWikiquoteApi(query, 'pt');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha ao consultar a Wikiquote.';
    throw new QuoteSearchError(message, localMatches);
  }

  const combined = [...localMatches];
  for (const remote of remoteMatches) {
    if (!combined.some(c => c.author.toLowerCase() === remote.author.toLowerCase())) {
      combined.push(remote);
    }
  }

  return combined;
}

/**
 * Resolve e valida uma citação colada ou selecionada pelo usuário
 */
export async function resolveQuoteFromText(rawText: string): Promise<QuoteItem> {
  const cleanText = rawText.replace(/^[“"'\s]+|[”"'\s]+$/g, '').trim();
  const normalized = normalizeText(cleanText);

  const exactMatch = CANONICAL_QUOTES_DATABASE.find(q => {
    const qNorm = normalizeText(q.text);
    return qNorm.includes(normalized) || normalized.includes(qNorm);
  });

  if (exactMatch) {
    return {
      ...exactMatch,
      text: cleanText.length > 10 ? cleanText : exactMatch.text,
    };
  }

  const searchResults = await searchQuotes(cleanText.slice(0, 80));
  if (searchResults.length > 0) {
    return searchResults[0];
  }

  return {
    id: `custom-${Date.now()}`,
    text: cleanText,
    author: 'Autor a Determinar',
    work: 'Página Web Capturada',
    year: `${new Date().getFullYear()}`,
    context: 'Aforismo Livre / Observação',
    tags: ['extraído', 'web'],
  };
}

export const CANON_DATABASE = CANONICAL_QUOTES_DATABASE;
