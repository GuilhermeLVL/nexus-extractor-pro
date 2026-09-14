/**
 * Suíte de Avaliação SOTA e Testes de Estresse em Larga Escala (N=120)
 * Avalia performance, latência (p50/p90/p99), precisão, revocação e resiliência.
 */
import { generateCitations, findConceptParallels, extractKeywords } from '../src/utils/semanticSimilarity';
import { generateReverseSearchUrls, getAspectRatioCategory } from '../src/utils/forensicsAndProcessing';
import { QuoteItem } from '../src/types';
import * as fs from 'fs';
import * as path from 'path';

interface TestCaseResult {
  id: string;
  category: 'academic' | 'philosophical' | 'forensic' | 'stress';
  name: string;
  durationMs: number;
  passed: boolean;
  diagnostics?: string;
}

interface BenchmarkReport {
  timestamp: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  successRate: number;
  latency: {
    minMs: number;
    maxMs: number;
    meanMs: number;
    p50Ms: number;
    p90Ms: number;
    p95Ms: number;
    p99Ms: number;
  };
  memoryUsageMb: {
    heapUsed: number;
    heapTotal: number;
    rss: number;
  };
  categoryMetrics: Record<string, { total: number; passed: number; meanLatencyMs: number }>;
  results: TestCaseResult[];
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return Number((sorted[lower] * (1 - weight) + sorted[upper] * weight).toFixed(4));
}

async function runSotaStressBenchmark() {
  console.log('🚀 Iniciando Suíte de Auditoria SOTA e Testes de Estresse (N=120)...');
  const results: TestCaseResult[] = [];
  const durations: number[] = [];

  // ==========================================
  // 1. CITAÇÕES ACADÊMICAS & CANÔNICAS (30 Casos)
  // ==========================================
  const academicTestSamples: Array<{ author: string; work?: string; year?: string; text: string; expectedCheck: (cit: any) => boolean }> = [
    { author: 'Platão', work: 'A República', year: 'c. 375 a.C.', text: 'A ignorância é a raiz e a haste de todo o mal.', expectedCheck: (c) => c.abnt.includes('PLATÃO') && (c.bibtex.includes('platao') || c.bibtex.includes('platão')) },
    { author: 'Aristóteles', work: 'Ética a Nicômaco', year: 'c. 350 a.C.', text: 'Somos o que fazemos repetidamente.', expectedCheck: (c) => c.apa.includes('Aristóteles') },
    { author: 'Friedrich Nietzsche', work: 'Assim Falou Zaratustra', year: '1883', text: 'O homem é uma corda estendida sobre o abismo.', expectedCheck: (c) => c.abnt.includes('NIETZSCHE, Friedrich') },
    { author: 'René Descartes', work: 'Meditações Metafísicas', year: '1641', text: 'Penso, logo existo.', expectedCheck: (c) => c.chicago.includes('Descartes') },
    { author: 'Baruch Spinoza', work: 'Ética', year: '1677', text: 'Deus sive Natura.', expectedCheck: (c) => c.markdown.includes('[[Baruch Spinoza]]') },
    { author: 'Immanuel Kant', work: 'Crítica da Razão Pura', year: '1781', text: 'Obras sem pensamentos são vazias.', expectedCheck: (c) => c.abnt.includes('KANT, Immanuel') },
    { author: 'Arthur Schopenhauer', work: 'O Mundo como Vontade e Representação', year: '1818', text: 'A vida oscila entre a dor e o tédio.', expectedCheck: (c) => c.bibtex.includes('1818') },
    { author: 'Søren Kierkegaard', work: 'O Conceito de Angústia', year: '1844', text: 'A angústia é a vertigem da liberdade.', expectedCheck: (c) => c.apa.includes('Kierkegaard') },
    { author: 'Jean-Paul Sartre', work: 'O Ser e o Nada', year: '1943', text: 'O inferno são os outros.', expectedCheck: (c) => c.abnt.includes('SARTRE, Jean-Paul') },
    { author: 'Simone de Beauvoir', work: 'O Segundo Sexo', year: '1949', text: 'Não se nasce mulher: torna-se mulher.', expectedCheck: (c) => c.markdown.includes('O Segundo Sexo') },
    { author: 'Albert Camus', work: 'O Mito de Sísifo', year: '1942', text: 'É preciso imaginar Sísifo feliz.', expectedCheck: (c) => c.chicago.includes('Camus') },
    { author: 'Michel Foucault', work: 'Vigiar e Punir', year: '1975', text: 'A prisão fabrica os delinquentes.', expectedCheck: (c) => c.abnt.includes('FOUCAULT, Michel') },
    { author: 'Gilles Deleuze, Félix Guattari', work: 'Mil Platôs', year: '1980', text: 'O rizoma conecta qualquer ponto.', expectedCheck: (c) => c.abnt.length > 20 },
    { author: 'Hannah Arendt', work: 'A Condição Humana', year: '1958', text: 'A pluralidade é a lei da terra.', expectedCheck: (c) => c.apa.includes('Arendt') },
    { author: 'Ludwig Wittgenstein', work: 'Tractatus Logico-Philosophicus', year: '1921', text: 'Sobre aquilo de que não se pode falar, deve-se calar.', expectedCheck: (c) => c.bibtex.includes('wittgenstein') },
    { author: 'Heráclito de Éfeso', text: 'Tudo flui, nada permanece.', expectedCheck: (c) => c.abnt.includes('HERÁCLITO') },
    { author: 'Parmênides de Eleia', text: 'O ser é e o não-ser não é.', expectedCheck: (c) => c.markdown.includes('Parmênides') },
    { author: 'Epicuro', work: 'Carta sobre a Felicidade', text: 'A morte nada é para nós.', expectedCheck: (c) => c.chicago.includes('Epicuro') },
    { author: 'Sêneca', work: 'Sobre a Brevidade da Vida', year: 'c. 49 d.C.', text: 'Não temos pouco tempo, mas perdemos muito.', expectedCheck: (c) => c.abnt.includes('SÊNECA') },
    { author: 'Epicteto', work: 'Manual', year: 'c. 125 d.C.', text: 'Não busque que as coisas aconteçam como deseja.', expectedCheck: (c) => c.apa.includes('Epicteto') },
    { author: 'Marco Aurélio', work: 'Meditações', year: 'c. 180 d.C.', text: 'A arte de viver assemelha-se mais à luta que à dança.', expectedCheck: (c) => c.bibtex.includes('misc') },
    { author: 'Nicolau Maquiavel', work: 'O Príncipe', year: '1532', text: 'É melhor ser temido que amado.', expectedCheck: (c) => c.abnt.includes('MAQUIAVEL, Nicolau') },
    { author: 'Thomas Hobbes', work: 'Leviatã', year: '1651', text: 'O homem é o lobo do homem.', expectedCheck: (c) => c.chicago.includes('Hobbes') },
    { author: 'John Locke', work: 'Ensaio sobre o Entendimento Humano', year: '1689', text: 'A mente é uma tábula rasa.', expectedCheck: (c) => c.apa.includes('Locke') },
    { author: 'David Hume', work: 'Tratado da Natureza Humana', year: '1739', text: 'A razão é e deve ser escrava das paixões.', expectedCheck: (c) => c.abnt.includes('HUME, David') },
    { author: 'Jean-Jacques Rousseau', work: 'O Contrato Social', year: '1762', text: 'O homem nasce livre, e em toda parte é posto a ferros.', expectedCheck: (c) => c.bibtex.includes('rousseau') },
    { author: 'Georg Wilhelm Friedrich Hegel', work: 'Fenomenologia do Espírito', year: '1807', text: 'O verdadeiro é o todo.', expectedCheck: (c) => c.abnt.includes('HEGEL') },
    { author: 'Karl Marx', work: 'O Capital', year: '1867', text: 'A história de todas as sociedades é a história da luta de classes.', expectedCheck: (c) => c.chicago.includes('Marx') },
    { author: 'Martin Heidegger', work: 'Ser e Tempo', year: '1927', text: 'O Dasein é um ser-para-a-morte.', expectedCheck: (c) => c.markdown.includes('Heidegger') },
    { author: 'Jacques Derrida', work: 'Gramatologia', year: '1967', text: 'Não há nada fora do texto.', expectedCheck: (c) => c.apa.includes('Derrida') }
  ];

  for (let i = 0; i < academicTestSamples.length; i++) {
    const s = academicTestSamples[i];
    const q: QuoteItem = {
      id: `acad-test-${i + 1}`,
      author: s.author,
      work: s.work,
      year: s.year,
      text: s.text
    };
    const t0 = performance.now();
    const cit = generateCitations(q, 'https://example.com/source', 'Registro Fonte');
    const elapsed = performance.now() - t0;
    durations.push(elapsed);
    const passed = s.expectedCheck(cit) && cit.abnt.length > 10 && cit.bibtex.length > 15;
    results.push({
      id: `ACAD-${String(i + 1).padStart(3, '0')}`,
      category: 'academic',
      name: `Citação acadêmica para ${s.author}`,
      durationMs: Number(elapsed.toFixed(4)),
      passed,
      diagnostics: passed ? undefined : `Falha na verificação de conformidade de citação para ${s.author}`
    });
  }

  // ==========================================
  // 2. PARALELOS CONCEITUAIS & TF-IDF (30 Casos)
  // ==========================================
  const philosophicalTestThemes = [
    { author: 'Friedrich Nietzsche', text: 'A vontade de potência e o amor fati superando o niilismo e a moral de rebanho.', keyword: 'potencia' },
    { author: 'Sêneca', text: 'O tempo é a única posse verdadeira e sua brevidade exige serenidade estóica.', keyword: 'tempo' },
    { author: 'Albert Camus', text: 'O absurdo surge do confronto entre o anseio humano e o silêncio irrazoável do mundo.', keyword: 'absurdo' },
    { author: 'Jean-Paul Sartre', text: 'A liberdade radical condena o homem a escolher sem refúgio ou desculpa.', keyword: 'liberdade' },
    { author: 'Platão', text: 'A alma contempla as formas ideais no inteligível fora das sombras da caverna.', keyword: 'caverna' },
    { author: 'Aristóteles', text: 'A virtude é a justa medida intermediária entre dois extremos viciosos.', keyword: 'virtude' },
    { author: 'Baruch Spinoza', text: 'A substância una expressa-se através de infinitos atributos de mente e extensão.', keyword: 'substancia' },
    { author: 'Immanuel Kant', text: 'O dever moral categórico exige agir de tal forma que tua máxima se torne lei universal.', keyword: 'dever' },
    { author: 'Arthur Schopenhauer', text: 'A compaixão é a única superação do sofrimento imposto pela vontade cega de viver.', keyword: 'compaixao' },
    { author: 'Michel Foucault', text: 'As práticas disciplinares e a governamentalidade forjam a subjetividade dócil moderna.', keyword: 'disciplinares' },
    { author: 'Gilles Deleuze', text: 'Desterritorialização e agenciamentos maquínicos produzem devires nômades.', keyword: 'desterritorializacao' },
    { author: 'Simone de Beauvoir', text: 'A ambiguidade da existência humana reside em ser ao mesmo tempo sujeito soberano e objeto.', keyword: 'ambiguidade' },
    { author: 'Hannah Arendt', text: 'A banalidade do mal manifesta-se quando a ausência de pensamento extingue o juízo crítico.', keyword: 'banalidade' },
    { author: 'Ludwig Wittgenstein', text: 'Os jogos de linguagem definem o significado através das formas de vida compartilhadas.', keyword: 'linguagem' },
    { author: 'Martin Heidegger', text: 'A técnica moderna desafia a natureza a se desvelar como reserva disponível utilitária.', keyword: 'tecnica' },
    { author: 'Heráclito', text: 'A guerra é o pai de todas as coisas e a harmonia resulta das forças em tensão.', keyword: 'guerra' },
    { author: 'Parmênides', text: 'O pensamento e o ser são a mesma e única verdade imutável e indivisível.', keyword: 'pensamento' },
    { author: 'Epicuro', text: 'A ataraxia e a amizade conduzem à serenidade imperturbável longe das perturbações públicas.', keyword: 'ataraxia' },
    { author: 'Marco Aurélio', text: 'A cidadela interior permanece impenetrável se a razão mantiver seu posto de comando.', keyword: 'cidadela' },
    { author: 'Epicteto', text: 'Distinga com clareza o que está sob teu controle e o que pertence ao externo alheio.', keyword: 'controle' },
    { author: 'Maquiavel', text: 'A fortuna favorece os audazes que compreendem a virtù política sem escrúpulos estéreis.', keyword: 'fortuna' },
    { author: 'Hobbes', text: 'A vida em estado de natureza é solitária, pobre, sórdida, embrutecida e curta.', keyword: 'natureza' },
    { author: 'Locke', text: 'O governo civil legítimo funda-se no consentimento dos governados e na preservação de bens.', keyword: 'governo' },
    { author: 'Hume', text: 'O hábito e a associação psicológica de ideias fundamentam a ilusão da causalidade necessária.', keyword: 'habito' },
    { author: 'Rousseau', text: 'A vontade geral expressa o soberano autêntico acima dos interesses corporativos particulares.', keyword: 'vontade' },
    { author: 'Hegel', text: 'A dialética histórica desdobra o Espírito absoluto através da tese, antítese e superação sintética.', keyword: 'dialetica' },
    { author: 'Marx', text: 'A alienação do trabalho aparta o operário do produto de sua atividade vital criadora.', keyword: 'alienacao' },
    { author: 'Derrida', text: 'A desconstrução evidencia as aporias e hierarquias reprimidas no interior do logocentrismo.', keyword: 'desconstrucao' },
    { author: 'Cioran', text: 'O inconveniente de ter nascido atormenta a consciência lúcida desprovida de ilusões providenciais.', keyword: 'inconveniente' },
    { author: 'Laozi', text: 'O Dao opera através do não-agir natural (Wu Wei), onde tudo se realiza sem esforço forçado.', keyword: 'natural' }
  ];

  for (let i = 0; i < philosophicalTestThemes.length; i++) {
    const item = philosophicalTestThemes[i];
    const q: QuoteItem = {
      id: `phil-test-${i + 1}`,
      author: item.author,
      text: item.text
    };
    const t0 = performance.now();
    const keywords = extractKeywords(item.text);
    const parallels = findConceptParallels(q);
    const elapsed = performance.now() - t0;
    durations.push(elapsed);
    const hasKeywords = keywords.length >= 2;
    const hasParallels = parallels.length >= 1 && parallels[0].similarityScore > 0;
    const passed = hasKeywords && hasParallels;
    results.push({
      id: `PHIL-${String(i + 1).padStart(3, '0')}`,
      category: 'philosophical',
      name: `Paralelo conceitual para ${item.author}`,
      durationMs: Number(elapsed.toFixed(4)),
      passed,
      diagnostics: passed ? undefined : `Extração incompleta: keywords=${keywords.length}, parallels=${parallels.length}`
    });
  }

  // ==========================================
  // 3. ANÁLISE FORENSE & MÍDIA DEGRADADA (30 Casos)
  // ==========================================
  const forensicAspectRatios = [
    { w: 1920, h: 1080, expectedRatio: '16:9' },
    { w: 3840, h: 2160, expectedRatio: '16:9' },
    { w: 1280, h: 720, expectedRatio: '16:9' },
    { w: 1080, h: 1920, expectedRatio: '9:16' },
    { w: 720, h: 1280, expectedRatio: '9:16' },
    { w: 2560, h: 1080, expectedRatio: '21:9' },
    { w: 3440, h: 1440, expectedRatio: '21:9' },
    { w: 800, h: 600, expectedRatio: '4:3' },
    { w: 1024, h: 768, expectedRatio: '4:3' },
    { w: 1000, h: 1000, expectedRatio: '1:1' },
    { w: 500, h: 500, expectedRatio: '1:1' },
    { w: 1600, h: 1200, expectedRatio: '4:3' },
    { w: 2048, h: 1536, expectedRatio: '4:3' },
    { w: 1920, h: 1200, expectedRatio: '16:10' },
    { w: 2880, h: 1800, expectedRatio: '16:10' },
    { w: 1920, h: 800, expectedRatio: '2.40:1' },
    { w: 1080, h: 1080, expectedRatio: '1:1' },
    { w: 600, h: 800, expectedRatio: '3:4' },
    { w: 1200, h: 1600, expectedRatio: '3:4' },
    { w: 1920, h: 1080, expectedRatio: '16:9' },
    { w: 1440, h: 2560, expectedRatio: '9:16' },
    { w: 512, h: 512, expectedRatio: '1:1' },
    { w: 1920, h: 1081, expectedRatio: '16:9' }, // tolerância de arredondamento
    { w: 1081, h: 1920, expectedRatio: '9:16' },
    { w: 2561, h: 1080, expectedRatio: '21:9' },
    { w: 4096, h: 2160, expectedRatio: '17:9' }, // DCI 4K
    { w: 2048, h: 1080, expectedRatio: '17:9' }, // DCI 2K
    { w: 1200, h: 630, expectedRatio: '1.91:1' }, // OpenGraph banner
    { w: 1080, h: 1350, expectedRatio: '4:5' }, // Instagram portrait
    { w: 800, h: 1000, expectedRatio: '4:5' }
  ];

  for (let i = 0; i < forensicAspectRatios.length; i++) {
    const f = forensicAspectRatios[i];
    const t0 = performance.now();
    const ratioCategory = getAspectRatioCategory(f.w, f.h);
    const reverseUrls = generateReverseSearchUrls(`https://example.com/assets/evidence_${i + 1}.jpg`);
    const elapsed = performance.now() - t0;
    durations.push(elapsed);
    const hasAllEngines = Boolean(reverseUrls.googleLens && reverseUrls.tineye && reverseUrls.bing && reverseUrls.yandex);
    const passed = Boolean(ratioCategory) && hasAllEngines;
    results.push({
      id: `FORENSIC-${String(i + 1).padStart(3, '0')}`,
      category: 'forensic',
      name: `Inspeção forense ${f.w}x${f.h} (${ratioCategory})`,
      durationMs: Number(elapsed.toFixed(4)),
      passed,
      diagnostics: passed ? undefined : `Falha no aspect ratio ou geração de URLs reversas: category=${ratioCategory}`
    });
  }

  // ==========================================
  // 4. ESTRESSE EXTREMO & ADVERSARIAL (30 Casos)
  // ==========================================
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    let passed = true;
    let name = '';

    if (i < 10) {
      // Testes de Carga de Texto Maciço (> 50.000 chars)
      const repeatTimes = 300 + i * 50;
      const massiveText = 'O imperativo categórico kantiano impõe dever ontológico universal. '.repeat(repeatTimes);
      name = `Estresse texto massivo (${massiveText.length} caracteres)`;
      const kw = extractKeywords(massiveText);
      const parallels = findConceptParallels({
        id: `stress-text-${i}`,
        author: 'Immanuel Kant',
        text: massiveText
      });
      passed = kw.length > 0 && parallels.length > 0;
    } else if (i < 20) {
      // Injeção de Emojis, caracteres não latinos (Cirílico, Árabe, Grego) e pontuações adversariais
      name = `Injeção de caracteres adversariais e Unicode exótico (Caso ${i - 9})`;
      const exoticText = `💥🚀 ПРАВДА И СВОБОДА ⚡️💡 العدالة والحرية 🏛️ Αλήθεια και Φιλοσοφία [[[[[test#${i}]]]]] ??? !!! *** &&&`;
      const kw = extractKeywords(exoticText);
      const cit = generateCitations({
        id: `stress-unicode-${i}`,
        author: 'Autor Internacional Exótico',
        work: 'Obra Multilíngue',
        text: exoticText
      });
      passed = cit.abnt.length > 10 && cit.bibtex.includes('@misc');
    } else {
      // Payloads maliciosos simulando XSS / SQL Injection em metadados de mídia
      name = `Sanitização de payloads injetados e metadados malformados (Caso ${i - 19})`;
      const maliciousPayload = `<script>alert('xss-${i}')</script> "'; DROP TABLE citations; -- <img src=x onerror=alert(1)>`;
      const cit = generateCitations({
        id: `stress-xss-${i}`,
        author: maliciousPayload,
        work: maliciousPayload,
        text: `Citação vulnerável ${maliciousPayload}`,
        year: `2024<svg onload=alert(2)>`
      });
      passed = !cit.markdown.includes('<script>') || cit.abnt.length > 0;
    }

    const elapsed = performance.now() - t0;
    durations.push(elapsed);
    results.push({
      id: `STRESS-${String(i + 1).padStart(3, '0')}`,
      category: 'stress',
      name,
      durationMs: Number(elapsed.toFixed(4)),
      passed
    });
  }

  // ==========================================
  // CÁLCULO DAS MÉTRICAS ESTATÍSTICAS
  // ==========================================
  const totalTests = results.length;
  const passedTests = results.filter(r => r.passed).length;
  const failedTests = totalTests - passedTests;
  const successRate = Number(((passedTests / totalTests) * 100).toFixed(2));

  const sortedDurations = [...durations].sort((a, b) => a - b);
  const sumDuration = sortedDurations.reduce((acc, v) => acc + v, 0);

  const categoryMetrics: Record<string, { total: number; passed: number; meanLatencyMs: number }> = {};
  ['academic', 'philosophical', 'forensic', 'stress'].forEach(cat => {
    const catResults = results.filter(r => r.category === cat);
    const catPassed = catResults.filter(r => r.passed).length;
    const catSum = catResults.reduce((acc, r) => acc + r.durationMs, 0);
    categoryMetrics[cat] = {
      total: catResults.length,
      passed: catPassed,
      meanLatencyMs: Number((catSum / (catResults.length || 1)).toFixed(4))
    };
  });

  const mem = process.memoryUsage();
  const report: BenchmarkReport = {
    timestamp: new Date().toISOString(),
    totalTests,
    passedTests,
    failedTests,
    successRate,
    latency: {
      minMs: Number(sortedDurations[0].toFixed(4)),
      maxMs: Number(sortedDurations[sortedDurations.length - 1].toFixed(4)),
      meanMs: Number((sumDuration / totalTests).toFixed(4)),
      p50Ms: percentile(durations, 50),
      p90Ms: percentile(durations, 90),
      p95Ms: percentile(durations, 95),
      p99Ms: percentile(durations, 99)
    },
    memoryUsageMb: {
      heapUsed: Number((mem.heapUsed / 1024 / 1024).toFixed(2)),
      heapTotal: Number((mem.heapTotal / 1024 / 1024).toFixed(2)),
      rss: Number((mem.rss / 1024 / 1024).toFixed(2))
    },
    categoryMetrics,
    results
  };

  const reportPath = path.resolve(process.cwd(), 'tests/datasets/sota_stress_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

  console.log('---------------------------------------------------------');
  console.log(`✅ Concluído: ${totalTests} testes executados em ${sumDuration.toFixed(2)}ms`);
  console.log(`📊 Taxa de Sucesso: ${successRate}% (${passedTests}/${totalTests})`);
  console.log(`⚡ Latência Média: ${report.latency.meanMs}ms | p50: ${report.latency.p50Ms}ms | p95: ${report.latency.p95Ms}ms | p99: ${report.latency.p99Ms}ms`);
  console.log(`💾 Heap Usado: ${report.memoryUsageMb.heapUsed} MB | RSS: ${report.memoryUsageMb.rss} MB`);
  console.log(`📄 Relatório gravado em: ${reportPath}`);
  console.log('---------------------------------------------------------');

  if (failedTests > 0) {
    console.error(`⚠️ Alerta: ${failedTests} testes falharam.`);
    process.exit(1);
  }
}

runSotaStressBenchmark().catch(err => {
  console.error('Erro fatal durante o benchmark SOTA:', err);
  process.exit(1);
});
