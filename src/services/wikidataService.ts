import { PhilosopherProfile } from '../types';

// Perfis fundamentais pré-indexados para resposta instantânea (0ms)
const CANONICAL_PHILOSOPHERS: Record<string, PhilosopherProfile> = {
  'seneca': {
    name: 'Sêneca (Lúcio Aneu Sêneca)',
    wikidataId: 'Q2054',
    era: 'Roma Antiga (Século I d.C.)',
    birthDeath: 'c. 4 a.C. – 65 d.C.',
    school: 'Estoicismo Romano',
    notableWorks: [
      'Epístolas Morais a Lucílio',
      'Sobre a Brevidade da Vida (De Brevitate Vitae)',
      'Sobre a Ira (De Ira)',
      'Sobre a Tranquilidade da Alma'
    ],
    keyIdeas: [
      'Controle sobre o tempo e brevidade da vida',
      'Distinção entre o que depende de nós e o que não depende',
      'Premeditatio Malorum (preparação prévia para adversidades)',
      'Ataraxia e serenidade diante do destino'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Doble_herma_de_S%C3%A9neca_y_S%C3%B3crates_%28Antikensammlung_Berlin%29_01.jpg/240px-Doble_herma_de_S%C3%A9neca_y_S%C3%B3crates_%28Antikensammlung_Berlin%29_01.jpg',
    description: 'Filósofo estóico, dramaturgo e estadista romano. Conselheiro do imperador Nero, dedicou sua obra à ética prática e ao cultivo da virtude interior.',
    contemporaryThinkers: ['Marco Aurélio', 'Epicteto', 'Cícero', 'Musônio Rufo']
  },
  'marco aurelio': {
    name: 'Marco Aurélio Antonino',
    wikidataId: 'Q1430',
    era: 'Roma Imperial (Século II d.C.)',
    birthDeath: '121 – 180 d.C.',
    school: 'Estoicismo Tardio / Filosofia Imperial',
    notableWorks: [
      'Meditações (Ta Eis Heauton)',
      'Correspondência com Cornélio Frontão'
    ],
    keyIdeas: [
      'Cidadania universal (Cosmopolitismo)',
      'Aceitação lúcida da impermanência e da mortalidade',
      'Dever cívico sem apego à vaidade ou aplauso externo',
      'Cidadela interior inexpugnável'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Statue_of_Marcus_Aurelius_Musei_Capitolini_MC1044.jpg/240px-Statue_of_Marcus_Aurelius_Musei_Capitolini_MC1044.jpg',
    description: 'Imperador romano apelidado de "o Filósofo". Governou durante guerras e pestes, registrando em seu diário íntimo reflexões sobre honra, humildade e dever.',
    contemporaryThinkers: ['Epicteto', 'Júnio Rústico', 'Sêneca', 'Galeno']
  },
  'epicteto': {
    name: 'Epicteto (Epictetus)',
    wikidataId: 'Q183144',
    era: 'Grécia / Roma Antiga',
    birthDeath: 'c. 50 – 135 d.C.',
    school: 'Estoicismo Antigo',
    notableWorks: [
      'Discursos (registrados por Arriano)',
      'Enchiridion (Manual de Epicteto)'
    ],
    keyIdeas: [
      'Dicotomia do Controle (Epictetian Fork)',
      'A mente como refúgio inviolável da liberdade',
      'Não desejar que os fatos ocorram como você quer, mas querer os fatos como ocorrem'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/Epicteti_Enchiridion_Latinis_versibus_adumbratum_%281715%29_Frontispiece.jpg/240px-Epicteti_Enchiridion_Latinis_versibus_adumbratum_%281715%29_Frontispiece.jpg',
    description: 'Nascido escravo em Hierápolis, obteve alforria e fundou uma influente escola de filosofia em Nicópolis.',
    contemporaryThinkers: ['Marco Aurélio', 'Sêneca', 'Musônio Rufo']
  },
  'nietzsche': {
    name: 'Friedrich Wilhelm Nietzsche',
    wikidataId: 'Q9358',
    era: 'Filosofia Moderna / Século XIX',
    birthDeath: '1844 – 1900',
    school: 'Vitalismo / Crítica da Metafísica / Perspectivismo',
    notableWorks: [
      'Assim Falou Zaratustra',
      'Além do Bem e do Mal',
      'A Genealogia da Moral',
      'O Crepúsculo dos Ídolos',
      'A Gaia Ciência'
    ],
    keyIdeas: [
      'Vontade de Potência (Wille zur Macht)',
      'Amor Fati e Eterno Retorno',
      'Crítica do niilismo e transvaloração de todos os valores',
      'O Übermensch (Além-do-Homem)'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Nietzsche187a.jpg/240px-Nietzsche187a.jpg',
    description: 'Filósofo, filólogo e ensaísta alemão. Questionou as fundações morais, religiosas e epistemológicas do Ocidente.',
    contemporaryThinkers: ['Arthur Schopenhauer', 'Søren Kierkegaard', 'Fiódor Dostoiévski', 'Lou Andreas-Salomé']
  },
  'sartre': {
    name: 'Jean-Paul Sartre',
    wikidataId: 'Q9364',
    era: 'Século XX / Pós-Guerra',
    birthDeath: '1905 – 1980',
    school: 'Existencialismo Ateu / Fenomenologia',
    notableWorks: [
      'O Ser e o Nada (1943)',
      'O Existencialismo é um Humanismo (1946)',
      'A Náusea (1938)',
      'Entre Quatro Paredes (1944)'
    ],
    keyIdeas: [
      'A existência precede a essência',
      'A condenação à liberdade absoluta',
      'A má-fé (mauvaise foi) como fuga da responsabilidade',
      'A angústia perante o abismo de escolhas'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ef/Sartre_1967_crop.jpg/240px-Sartre_1967_crop.jpg',
    description: 'Filósofo, escritor e dramaturgo francês. Principal expoente do existencialismo, recusou o Prêmio Nobel de Literatura em 1964.',
    contemporaryThinkers: ['Albert Camus', 'Simone de Beauvoir', 'Maurice Merleau-Ponty', 'Martin Heidegger']
  },
  'camus': {
    name: 'Albert Camus',
    wikidataId: 'Q34670',
    era: 'Século XX',
    birthDeath: '1913 – 1960',
    school: 'Absurdismo / Existencialismo Humanista',
    notableWorks: [
      'O Mito de Sísifo (1942)',
      'O Estrangeiro (1942)',
      'A Peste (1947)',
      'O Homem Revoltado (1951)'
    ],
    keyIdeas: [
      'O Absurdo: choque entre a sede humana de sentido e o silêncio do universo',
      'A revolta lúcida sem suicídio',
      'Sísifo feliz perante sua pedra',
      'A solidariedade humana na luta contra o sofrimento'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Albert_Camus%2C_gagnant_de_prix_Nobel%2C_portrait_en_buste%2C_pos%C3%A9_au_bureau%2C_faisant_face_%C3%A0_gauche%2C_cigarette_de_fumeur_%C3%A0_la_main.jpg/240px-Albert_Camus.jpg',
    description: 'Escritor, filósofo e jornalista franco-argelino. Prêmio Nobel de Literatura de 1957 por suas reflexões sobre a dignidade humana diante do absurdo.',
    contemporaryThinkers: ['Jean-Paul Sartre', 'Simone de Beauvoir', 'Franz Kafka', 'Friedrich Nietzsche']
  },
  'machado de assis': {
    name: 'Joaquim Maria Machado de Assis',
    wikidataId: 'Q119818',
    era: 'Brasil Imperial / Século XIX',
    birthDeath: '1839 – 1908',
    school: 'Realismo / Filosofia Cética Brasileira',
    notableWorks: [
      'Memórias Póstumas de Brás Cubas (1881)',
      'Dom Casmurro (1899)',
      'Quincas Borba (1891)',
      'O Alienista (1882)'
    ],
    keyIdeas: [
      'Humanitismo (paródia ao Positivismo e Darwinismo Social)',
      'Desilusão com as ilusões morais da burguesia',
      'O narrador não confiável e a relatividade da verdade',
      'Ao vencedor, as batatas (a lei cega da luta pela vida)'
    ],
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Machado_de_Assis_real.jpg/240px-Machado_de_Assis_real.jpg',
    description: 'Maior escritor da literatura brasileira e fundador da Academia Brasileira de Letras. Explorou com fina ironia a psicologia humana e os dilemas morais.',
    contemporaryThinkers: ['Arthur Schopenhauer', 'Eça de Queirós', 'Lima Barreto', 'Auguste Comte']
  }
};

/**
 * Busca perfil ontológico do pensador/autor (primeiro via base local, depois Wikidata)
 */
export async function getPhilosopherProfile(authorName: string): Promise<PhilosopherProfile | null> {
  const normalized = authorName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // 1. Verificação local instantânea
  for (const [key, profile] of Object.entries(CANONICAL_PHILOSOPHERS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return profile;
    }
  }

  // 2. Consulta à API pública da Wikidata
  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      authorName
    )}&language=pt&format=json&limit=1&origin=*`;

    const res = await fetch(searchUrl);
    if (!res.ok) return null;
    const data = await res.json();
    const entity = data?.search?.[0];

    if (!entity) return null;

    return {
      name: entity.label || authorName,
      wikidataId: entity.id,
      description: entity.description || 'Autor / Pensador histórico catalogado na Wikidata',
      school: 'Filosofia / Literatura Universal',
      notableWorks: ['Verificado na Wikidata'],
      keyIdeas: ['Conceito referenciado em ontologia livre'],
      contemporaryThinkers: ['Pensadores da mesma época catalogados na base de conhecimento'],
    };
  } catch (err) {
    console.warn('[Wikidata] Falha ao consultar autor:', err);
    return null;
  }
}
