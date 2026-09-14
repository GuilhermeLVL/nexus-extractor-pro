import { PhilosopherProfile } from '../types';

const CANONICAL_PHILOSOPHERS: Record<string, PhilosopherProfile> = {
  'seneca': {
    id: 'phil-seneca',
    name: 'Sêneca (Lucius Annaeus Seneca)',
    wikidataId: 'Q2054',
    era: 'Roma Antiga (Século I d.C.)',
    birthYear: 'c. 4 a.C.',
    deathYear: '65 d.C.',
    movements: ['Estoicismo Romano', 'Filosofia Prática'],
    canonicalWorks: [
      'Epístolas Morais a Lucílio',
      'Sobre a Brevidade da Vida (De Brevitate Vitae)',
      'Sobre a Tranquilidade da Alma'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Doble_herma_de_S%C3%A9neca_y_S%C3%B3crates_%28Antikensammlung_Berlin%29_01.jpg/240px-Doble_herma_de_S%C3%A9neca_y_S%C3%B3crates_%28Antikensammlung_Berlin%29_01.jpg',
    description: 'Filósofo estóico, dramaturgo e estadista romano. Conselheiro do imperador Nero, dedicou sua obra à ética prática e ao cultivo da virtude interior.',
    contemporaries: ['Marco Aurélio', 'Epicteto', 'Cícero', 'Musônio Rufo']
  },
  'marco aurelio': {
    id: 'phil-marcus',
    name: 'Marco Aurélio Antonino',
    wikidataId: 'Q1430',
    era: 'Roma Imperial (Século II d.C.)',
    birthYear: '121 d.C.',
    deathYear: '180 d.C.',
    movements: ['Estoicismo Tardio', 'Filosofia Imperial'],
    canonicalWorks: [
      'Meditações (Ta Eis Heauton)',
      'Correspondência com Cornélio Frontão'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Statue_of_Marcus_Aurelius_Musei_Capitolini_MC1044.jpg/240px-Statue_of_Marcus_Aurelius_Musei_Capitolini_MC1044.jpg',
    description: 'Imperador romano apelidado de "o Filósofo". Governou durante guerras e pestes, registrando em seu diário íntimo reflexões sobre honra, humildade e dever.',
    contemporaries: ['Epicteto', 'Júnio Rústico', 'Sêneca', 'Galeno']
  },
  'epicteto': {
    id: 'phil-epictetus',
    name: 'Epicteto (Epictetus)',
    wikidataId: 'Q183144',
    era: 'Grécia / Roma Antiga',
    birthYear: 'c. 50 d.C.',
    deathYear: '135 d.C.',
    movements: ['Estoicismo Antigo', 'Dicotomia do Controle'],
    canonicalWorks: [
      'Discursos (registrados por Arriano)',
      'Enchiridion (Manual de Epicteto)'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/Epicteti_Enchiridion_Latinis_versibus_adumbratum_%281715%29_Frontispiece.jpg/240px-Epicteti_Enchiridion_Latinis_versibus_adumbratum_%281715%29_Frontispiece.jpg',
    description: 'Nascido escravo em Hierápolis, obteve alforria e fundou uma influente escola de filosofia em Nicópolis.',
    contemporaries: ['Marco Aurélio', 'Sêneca', 'Musônio Rufo']
  },
  'nietzsche': {
    id: 'phil-nietzsche',
    name: 'Friedrich Wilhelm Nietzsche',
    wikidataId: 'Q9358',
    era: 'Filosofia Moderna / Século XIX',
    birthYear: '1844',
    deathYear: '1900',
    movements: ['Vitalismo', 'Perspectivismo', 'Crítica da Moral'],
    canonicalWorks: [
      'Assim Falou Zaratustra',
      'Além do Bem e do Mal',
      'A Genealogia da Moral',
      'O Crepúsculo dos Ídolos'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Nietzsche187a.jpg/240px-Nietzsche187a.jpg',
    description: 'Filósofo, filólogo e ensaísta alemão. Questionou as fundações morais, religiosas e epistemológicas da civilização ocidental.',
    contemporaries: ['Arthur Schopenhauer', 'Søren Kierkegaard', 'Fiódor Dostoiévski']
  },
  'sartre': {
    id: 'phil-sartre',
    name: 'Jean-Paul Sartre',
    wikidataId: 'Q9364',
    era: 'Século XX / Pós-Guerra',
    birthYear: '1905',
    deathYear: '1980',
    movements: ['Existencialismo Ateu', 'Fenomenologia'],
    canonicalWorks: [
      'O Ser e o Nada (1943)',
      'O Existencialismo é um Humanismo (1946)',
      'A Náusea (1938)'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ef/Sartre_1967_crop.jpg/240px-Sartre_1967_crop.jpg',
    description: 'Filósofo, escritor e dramaturgo francês. Principal expoente do existencialismo europeu.',
    contemporaries: ['Albert Camus', 'Simone de Beauvoir', 'Maurice Merleau-Ponty']
  },
  'camus': {
    id: 'phil-camus',
    name: 'Albert Camus',
    wikidataId: 'Q34670',
    era: 'Século XX',
    birthYear: '1913',
    deathYear: '1960',
    movements: ['Absurdismo', 'Existencialismo Humanista'],
    canonicalWorks: [
      'O Mito de Sísifo (1942)',
      'O Estrangeiro (1942)',
      'A Peste (1947)'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Albert_Camus%2C_gagnant_de_prix_Nobel%2C_portrait_en_buste%2C_pos%C3%A9_au_bureau%2C_faisant_face_%C3%A0_gauche%2C_cigarette_de_fumeur_%C3%A0_la_main.jpg/240px-Albert_Camus.jpg',
    description: 'Escritor e filósofo franco-argelino. Prêmio Nobel de Literatura de 1957 por suas reflexões sobre o absurdo da existência.',
    contemporaries: ['Jean-Paul Sartre', 'Simone de Beauvoir', 'Franz Kafka']
  },
  'machado de assis': {
    id: 'phil-machado',
    name: 'Joaquim Maria Machado de Assis',
    wikidataId: 'Q119818',
    era: 'Brasil Imperial / Século XIX',
    birthYear: '1839',
    deathYear: '1908',
    movements: ['Realismo Brasileiro', 'Ironia Filosófica'],
    canonicalWorks: [
      'Memórias Póstumas de Brás Cubas (1881)',
      'Dom Casmurro (1899)',
      'Quincas Borba (1891)'
    ],
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Machado_de_Assis_real.jpg/240px-Machado_de_Assis_real.jpg',
    description: 'Maior escritor da literatura brasileira e fundador da Academia Brasileira de Letras.',
    contemporaries: ['Arthur Schopenhauer', 'Eça de Queirós', 'Lima Barreto']
  }
};

/**
 * Consulta perfil ontológico do pensador/autor (primeiro via base local, depois Wikidata)
 */
export async function getPhilosopherProfile(authorName: string): Promise<PhilosopherProfile | null> {
  const normalized = authorName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  for (const [key, profile] of Object.entries(CANONICAL_PHILOSOPHERS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return profile;
    }
  }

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
      id: `wd-${entity.id}`,
      name: entity.label || authorName,
      wikidataId: entity.id,
      description: entity.description || 'Autor / Pensador histórico catalogado na Wikidata',
      movements: ['Filosofia / Literatura Universal'],
      canonicalWorks: ['Verificado na Wikidata'],
      contemporaries: ['Pensadores da mesma época catalogados na base de conhecimento'],
    };
  } catch (err) {
    console.warn('[Wikidata] Falha ao consultar autor:', err);
    return null;
  }
}
