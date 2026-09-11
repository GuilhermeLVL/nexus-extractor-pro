import { QuoteItem, QuoteVerificationStatus } from '../types';

// Base offline canônica para respostas instantâneas e resiliência offline
const CANONICAL_QUOTES_DATABASE: QuoteItem[] = [
  {
    id: 'canon-1',
    text: 'A sorte é o que acontece quando a preparação encontra a oportunidade.',
    author: 'Sêneca (Lucius Annaeus Seneca)',
    work: 'Epístolas Morais a Lucílio',
    yearOrEra: 'c. 65 d.C.',
    schoolOrMovement: 'Estoicismo Romano',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/S%C3%AAneca',
    tags: ['sorte', 'preparação', 'oportunidade', 'destino', 'virtude'],
  },
  {
    id: 'canon-2',
    text: 'Sofremos mais frequentemente na imaginação do que na realidade.',
    author: 'Sêneca (Lucius Annaeus Seneca)',
    work: 'Cartas de um Estóico (Epístola XIII)',
    yearOrEra: 'c. 64 d.C.',
    schoolOrMovement: 'Estoicismo Romano',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/S%C3%AAneca',
    tags: ['medo', 'ansiedade', 'imaginação', 'realidade', 'mente'],
  },
  {
    id: 'canon-3',
    text: 'A felicidade da sua vida depende da qualidade dos seus pensamentos.',
    author: 'Marco Aurélio',
    work: 'Meditações (Livro IV)',
    yearOrEra: 'c. 170-180 d.C.',
    schoolOrMovement: 'Estoicismo Imperial',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Marco_Aur%C3%A9lio',
    tags: ['pensamento', 'felicidade', 'mente', 'disciplina'],
  },
  {
    id: 'canon-4',
    text: 'Não nos afetam as coisas que acontecem, mas sim a opinião que temos sobre elas.',
    author: 'Epicteto',
    work: 'Enchiridion (Manual de Epicteto)',
    yearOrEra: 'c. 125 d.C.',
    schoolOrMovement: 'Estoicismo Antigo',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Epicteto',
    tags: ['percepção', 'julgamento', 'controle', 'liberdade'],
  },
  {
    id: 'canon-5',
    text: 'Aquele que tem uma razão para viver pode suportar quase qualquer como.',
    author: 'Friedrich Nietzsche',
    work: 'Crepúsculo dos Ídolos (Máximas e Flechas)',
    yearOrEra: '1889',
    schoolOrMovement: 'Vitalismo / Filosofia da Vontade',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Friedrich_Nietzsche',
    tags: ['propósito', 'vontade', 'sofrimento', 'resiliência', 'vida'],
  },
  {
    id: 'canon-6',
    text: 'Amor Fati: não desejar que nada seja diferente, nem para a frente, nem para trás, nem em toda a eternidade.',
    author: 'Friedrich Nietzsche',
    work: 'Ecce Homo',
    yearOrEra: '1888',
    schoolOrMovement: 'Vitalismo / Perspectivismo',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Friedrich_Nietzsche',
    tags: ['amor fati', 'destino', 'aceitação', 'afirmação da vida'],
  },
  {
    id: 'canon-7',
    text: 'A vida sem reflexão não vale a pena ser vivida.',
    author: 'Sócrates (Platão)',
    work: 'Apologia de Sócrates (38a)',
    yearOrEra: '399 a.C.',
    schoolOrMovement: 'Filosofia Clássica Grega',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/S%C3%B3crates',
    tags: ['exame', 'autoconhecimento', 'razão', 'verdade'],
  },
  {
    id: 'canon-8',
    text: 'O homem está condenado a ser livre; porque, uma vez lançado no mundo, ele é responsável por tudo o que faz.',
    author: 'Jean-Paul Sartre',
    work: 'O Existencialismo é um Humanismo',
    yearOrEra: '1946',
    schoolOrMovement: 'Existencialismo Francês',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Jean-Paul_Sartre',
    tags: ['liberdade', 'responsabilidade', 'existência', 'escolha'],
  },
  {
    id: 'canon-9',
    text: 'No meio do inverno, aprendi finalmente que havia dentro de mim um verão invencível.',
    author: 'Albert Camus',
    work: 'O Verão (Retorno a Tipasa)',
    yearOrEra: '1954',
    schoolOrMovement: 'Absurdismo / Existencialismo',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Albert_Camus',
    tags: ['esperança', 'resiliência', 'superação', 'absurdo'],
  },
  {
    id: 'canon-10',
    text: 'Ao vencedor, as batatas!',
    author: 'Machado de Assis',
    work: 'Quincas Borba (Humanitismo)',
    yearOrEra: '1891',
    schoolOrMovement: 'Realismo Brasileiro / Ironia Cética',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Machado_de_Assis',
    tags: ['sobrevivência', 'sociedade', 'ironia', 'humanitismo', 'brasil'],
  },
  {
    id: 'canon-11',
    text: 'A loucura, objeto dos meus estudos, era até agora uma ilha perdida no oceano da razão; começo a suspeitar que é um continente.',
    author: 'Machado de Assis',
    work: 'O Alienista',
    yearOrEra: '1882',
    schoolOrMovement: 'Realismo Psicológico',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Machado_de_Assis',
    tags: ['loucura', 'razão', 'ciência', 'ironia'],
  },
  {
    id: 'canon-12',
    text: 'Renda-se, como eu me rendi. Mergulhe no que você não conhece como eu mergulhei.',
    author: 'Clarice Lispector',
    work: 'Água Viva',
    yearOrEra: '1973',
    schoolOrMovement: 'Modernismo Brasileiro / Prosa Introspectiva',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Clarice_Lispector',
    tags: ['entrega', 'mistério', 'existência', 'profundidade'],
  },
  {
    id: 'canon-13',
    text: 'Penso, logo existo (Cogito, ergo sum).',
    author: 'René Descartes',
    work: 'Discurso sobre o Método',
    yearOrEra: '1637',
    schoolOrMovement: 'Racionalismo Moderno',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Ren%C3%A9_Descartes',
    tags: ['dúvida metódica', 'razão', 'consciência', 'certeza'],
  },
  {
    id: 'canon-14',
    text: 'O coração tem razões que a própria razão desconhece.',
    author: 'Blaise Pascal',
    work: 'Pensamentos (Pensées)',
    yearOrEra: '1670',
    schoolOrMovement: 'Fideísmo Racional / Humanismo Cristão',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Blaise_Pascal',
    tags: ['coração', 'razão', 'intuição', 'fé', 'humanidade'],
  },
  {
    id: 'canon-15',
    text: 'Tudo flui, nada permanece igual; ninguém pode banhar-se duas vezes no mesmo rio.',
    author: 'Heráclito de Éfeso',
    work: 'Fragmentos',
    yearOrEra: 'c. 500 a.C.',
    schoolOrMovement: 'Filosofia Pré-Socrática / Devir',
    status: 'canonical',
    sourceUrl: 'https://pt.wikiquote.org/wiki/Her%C3%A1clito',
    tags: ['mudança', 'tempo', 'devir', 'natureza', 'fluxo'],
  }
];

// Helper: normaliza string para busca insensível a acentos e pontuação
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
 * Consulta a MediaWiki API pública da Wikiquote (em PT ou EN) sem requisição de API Key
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

    if (!res.ok) return [];
    const data = await res.json();
    const searchResults = data?.query?.search || [];

    const results: QuoteItem[] = [];

    for (const item of searchResults.slice(0, 5)) {
      // Remove tags HTML de destaque <span class="searchmatch">
      const snippetClean = (item.snippet || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .trim();

      if (snippetClean.length > 15) {
        results.push({
          id: `wq-${lang}-${item.pageid}`,
          text: snippetClean,
          author: item.title,
          work: `Wikiquote (${lang.toUpperCase()})`,
          yearOrEra: 'Registro Histórico',
          schoolOrMovement: 'Filosofia / Literatura',
          status: 'attributed',
          sourceUrl: `https://${lang}.wikiquote.org/?curid=${item.pageid}`,
          tags: [item.title.toLowerCase(), 'wikiquote'],
        });
      }
    }

    return results;
  } catch (err) {
    console.warn('[Wikiquote] Falha ao consultar API MediaWiki:', err);
    return [];
  }
}

/**
 * Pesquisa em texto livre combinando o banco canônico e a Wikiquote API
 */
export async function searchQuotes(query: string): Promise<QuoteItem[]> {
  if (!query || query.trim().length === 0) {
    return CANONICAL_QUOTES_DATABASE.slice(0, 8);
  }

  const normalizedQuery = normalizeText(query);
  const queryTokens = normalizedQuery.split(' ').filter(t => t.length > 2);

  // 1. Busca no acervo canônico local
  const localMatches = CANONICAL_QUOTES_DATABASE.filter(item => {
    const itemNorm = normalizeText(`${item.text} ${item.author} ${item.work || ''} ${item.schoolOrMovement || ''} ${(item.tags || []).join(' ')}`);
    return queryTokens.some(token => itemNorm.includes(token));
  }).sort((a, b) => {
    // Ordena por quantidade de palavras coincidentes
    const aCount = queryTokens.filter(t => normalizeText(a.text + a.author).includes(t)).length;
    const bCount = queryTokens.filter(t => normalizeText(b.text + b.author).includes(t)).length;
    return bCount - aCount;
  });

  // Se houver matches locais fortes, retornar de imediato
  if (localMatches.length >= 3) {
    return localMatches;
  }

  // 2. Consulta à Wikiquote em background para enriquecer
  try {
    const remoteMatches = await fetchWikiquoteApi(query, 'pt');
    const combined = [...localMatches];

    // Adiciona itens remotos evitando duplicatas
    for (const remote of remoteMatches) {
      if (!combined.some(c => c.author.toLowerCase() === remote.author.toLowerCase())) {
        combined.push(remote);
      }
    }

    return combined.length > 0 ? combined : CANONICAL_QUOTES_DATABASE.slice(0, 6);
  } catch {
    return localMatches.length > 0 ? localMatches : CANONICAL_QUOTES_DATABASE.slice(0, 6);
  }
}

/**
 * Resolve e valida uma citação colada ou selecionada pelo usuário
 */
export async function resolveQuoteFromText(rawText: string): Promise<QuoteItem> {
  const cleanText = rawText.replace(/^[“"'\s]+|[”"'\s]+$/g, '').trim();
  const normalized = normalizeText(cleanText);

  // Verifica se coincide com alguma citação canônica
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

  // Se não encontrar correspondência exata, tentar extrair autor da Wikiquote
  const searchResults = await searchQuotes(cleanText.slice(0, 80));
  if (searchResults.length > 0 && searchResults[0].status === 'canonical') {
    return searchResults[0];
  }

  // Fallback estruturado para citação livre do usuário
  return {
    id: `custom-${Date.now()}`,
    text: cleanText,
    author: 'Autor a Determinar',
    work: 'Página Web Capturada',
    yearOrEra: `${new Date().getFullYear()}`,
    schoolOrMovement: 'Aforismo Livre / Observação',
    status: 'unverified',
    tags: ['extraído', 'web'],
    extractedAt: Date.now(),
  };
}

export const CANON_DATABASE = CANONICAL_QUOTES_DATABASE;
