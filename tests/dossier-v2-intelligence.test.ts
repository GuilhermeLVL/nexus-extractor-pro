/**
 * Nexus Extractor Pro — Teste de Integridade da Engine de Dossie v2
 * 
 * Valida:
 * 1. Resolucao e parsing de timestamps da Wayback Machine CDX.
 * 2. Raspador forense com deteccao de Schema.org, OpenGraph e Last-Modified.
 * 3. Ranqueamento cronologico (origem -> propagacao) e por relevancia.
 * 4. Sintese executiva do Dossie v2 com Grafo de Conhecimento e Zero Alucinacao.
 */

import assert from "node:assert";
import { parseCdxTimestamp, queryEarliestArchiveSnapshot } from "../src/services/dossier/waybackArchiveService";
import { normalizeIsoDate, scrapeForensicSource } from "../src/services/dossier/forensicSourceScraper";
import { trackAppearancesAcrossWeb } from "../src/services/dossier/reverseIntelligenceEngine";
import { sortWebAppearances, sortTimelineEvents } from "../src/services/dossier/dossierRankingService";
import { synthesizeNexusDossierV2 } from "../src/services/dossier/dossierSynthesizer";
import { WebAppearance, DossierV2Target } from "../src/types/dossier";

async function runTests() {
  console.log("\n--- [TEST SUITE] Dossie v2 & Intelligence Automation Engine ---");

  // Teste 1: Parsing de Timestamp CDX da Wayback Machine
  {
    console.log("  [1] Validando parsing de timestamps CDX");
    const iso1 = parseCdxTimestamp("20210412101530");
    assert.strictEqual(iso1, "2021-04-12T10:15:30.000Z");

    const iso2 = parseCdxTimestamp("19981205");
    assert.strictEqual(iso2, "1998-12-05T00:00:00.000Z");

    const invalid = parseCdxTimestamp("invalid");
    assert.strictEqual(invalid, null);
    console.log("      OK: Timestamps CDX convertidos com exatidao para ISO UTC.");
  }

  // Teste 2: Mock de Consulta a Wayback Machine CDX
  {
    console.log("  [2] Validando consulta simulada ao CDX Server");
    const mockFetch = async (url: string) => {
      const mockCdxData = [
        ["timestamp", "original", "mimetype", "statuscode", "digest"],
        ["20150601120000", "https://example.com/artigo", "text/html", "200", "ABCD1234"],
      ];
      return {
        ok: true,
        status: 200,
        json: async () => mockCdxData,
      } as any;
    };

    const result = await queryEarliestArchiveSnapshot("https://example.com/artigo", mockFetch as any);
    assert.strictEqual(result.hasSnapshot, true);
    assert.strictEqual(result.earliestRecord?.timestamp, "2015-06-01T12:00:00.000Z");
    assert.ok(result.earliestRecord?.archiveSnapshotUrl.includes("20150601120000"));
    console.log("      OK: Retorno CDX parseado em registro de arquivo verificavel.");
  }

  // Teste 3: Normalizacao de Datas Forenses
  {
    console.log("  [3] Validando normalizacao forense de datas");
    const iso = normalizeIsoDate("2023-08-15T14:30:00-03:00");
    assert.ok(iso && iso.startsWith("2023-08-15T17:30:00"));

    const invalidDate = normalizeIsoDate("data-inventada");
    assert.strictEqual(invalidDate, undefined);
    console.log("      OK: Datas invalidas rejeitadas, datas validas normalizadas para UTC.");
  }

  // Teste 4: Ordenacao Cronologica e por Relevancia
  {
    console.log("  [4] Validando ordenacao multi-criterio de aparicoes");
    const sampleAppearances: WebAppearance[] = [
      {
        id: "app-1",
        order: 1,
        url: "https://noticia-recente.com/post",
        title: "Noticia Recente",
        domain: "noticia-recente.com",
        datePublished: "2024-01-10T10:00:00Z",
        dateConfidence: "verified_metadata",
        platform: "noticia-recente.com",
        matchType: "exact_image",
        relevanceScore: 0.9,
        summaryExcerpt: "Publicado em 2024",
        verifiedStatus: "accessible_200",
      },
      {
        id: "app-2",
        order: 2,
        url: "https://arquivo-antigo.org/origem",
        title: "Arquivo Original",
        domain: "arquivo-antigo.org",
        datePublished: "2018-05-20T08:00:00Z",
        dateConfidence: "verified_archive",
        platform: "arquivo-antigo.org",
        matchType: "exact_image",
        relevanceScore: 0.95,
        summaryExcerpt: "Publicado em 2018",
        verifiedStatus: "accessible_200",
      },
      {
        id: "app-3",
        order: 3,
        url: "https://sem-data.com/pagina",
        title: "Pagina Sem Data",
        domain: "sem-data.com",
        dateConfidence: "indeterminate",
        platform: "sem-data.com",
        matchType: "visually_similar",
        relevanceScore: 0.7,
        summaryExcerpt: "Sem data disponivel",
        verifiedStatus: "accessible_200",
      },
    ];

    // Ordenacao Cronologica Ascendente (Origem primeiro)
    const sortedChronological = sortWebAppearances(sampleAppearances, "chronological_asc");
    assert.strictEqual(sortedChronological[0].id, "app-2", "O item mais antigo (2018) deve ser o primeiro");
    assert.strictEqual(sortedChronological[1].id, "app-1", "O item mais recente (2024) deve ser o segundo");
    assert.strictEqual(sortedChronological[2].id, "app-3", "Itens sem data devem ficar no final");
    assert.strictEqual(sortedChronological[0].order, 1);
    assert.strictEqual(sortedChronological[1].order, 2);
    assert.strictEqual(sortedChronological[2].order, 3);

    // Ordenacao por Relevancia
    const sortedRelevance = sortWebAppearances(sampleAppearances, "relevance_desc");
    assert.strictEqual(sortedRelevance[0].id, "app-2", "Item com score 0.95 vem primeiro");
    assert.strictEqual(sortedRelevance[1].id, "app-1", "Item com score 0.90 vem segundo");
    assert.strictEqual(sortedRelevance[2].id, "app-3", "Item com score 0.70 vem terceiro");
    console.log("      OK: Ordenacao cronologica e por relevancia testadas com sucesso.");
  }

  // Teste 5: Sintese de Dossie v2 e Regra de Zero Alucinacao
  {
    console.log("  [5] Validando montagem do Dossie v2 e integridade");
    const target: DossierV2Target = {
      type: "image",
      primaryUrl: "https://example.com/imagem-teste.jpg",
      contextTitle: "Acervo Historico de Fotografia",
      fingerprints: {
        sha256: "abc123def456",
        dimensions: { width: 1200, height: 800 },
      },
    };

    const appearances: WebAppearance[] = [
      {
        id: "app-10",
        order: 1,
        url: "https://agencia-noticias.com/materia",
        title: "Primeira Reportagem",
        domain: "agencia-noticias.com",
        author: "Carlos Silva",
        datePublished: "2019-03-01T12:00:00Z",
        dateConfidence: "verified_metadata",
        platform: "agencia-noticias.com",
        matchType: "exact_image",
        relevanceScore: 0.98,
        summaryExcerpt: "Documento historico recuperado.",
        verifiedStatus: "accessible_200",
      },
    ];

    const dossier = synthesizeNexusDossierV2({
      target,
      appearances,
      unavailable: [
        { field: "comments", reason: "Nenhum comentario publico detectado nesta fonte" },
      ],
      durationMs: 250,
      sortCriteria: "chronological_asc",
    });

    assert.strictEqual(dossier.schemaVersion, "2.0");
    assert.strictEqual(dossier.originProvenance.earliestDetectedDate, "2019-03-01T12:00:00Z");
    assert.strictEqual(dossier.webAppearances.length, 1);
    assert.strictEqual(dossier.timelineOfAppearances.length, 1);
    assert.strictEqual(dossier.knowledgeGraph.nodes.length, 3); // Target + Platform + Author
    assert.strictEqual(dossier.knowledgeGraph.edges.length, 2);
    assert.strictEqual(dossier.unverifiedOrUnavailable.length, 1);
    assert.ok(dossier.markdownExecutiveReport.includes("# Dossiê de Inteligência e Rastreabilidade Web"));
    assert.ok(dossier.markdownExecutiveReport.includes("Carlos Silva"));
    assert.ok(dossier.markdownExecutiveReport.includes("https://agencia-noticias.com/materia"));
    console.log("      OK: Dossie v2 sintetizado com Grafo de Conhecimento e relatorio em Markdown.");
  }

  // Teste 6: Rotulos honestos sem chaves de busca reversa (audit/reports/17 §6, D2-1 a D2-7)
  {
    console.log("  [6] Validando rotulos da pagina de captura e das datas");
    const pageUrl = "https://blog.example.org/post-com-foto";
    const assetUrl = "https://cdn.example.org/foto.jpg";
    const html =
      "<html><head><title>Post com foto</title></head><body><p>Um paragrafo de conteudo com mais de quarenta caracteres para o excerto.</p></body></html>";
    const pageResponse = () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ "last-modified": "Tue, 10 Mar 2020 10:00:00 GMT", "content-type": "text/html" }),
        text: async () => html,
      }) as any;

    const mockFetch = (async (url: string) => {
      if (url.startsWith("https://web.archive.org/cdx")) {
        const isAsset = url.includes(encodeURIComponent(assetUrl));
        const rows = isAsset
          ? [["timestamp"]]
          : [["timestamp", "original", "mimetype", "statuscode", "digest"], ["20160101000000", pageUrl, "text/html", "200", "X"]];
        return { ok: true, status: 200, json: async () => rows } as any;
      }
      return pageResponse();
    }) as unknown as typeof fetch;

    const scraped = await scrapeForensicSource(pageUrl, (async () => pageResponse()) as unknown as typeof fetch);
    assert.strictEqual(scraped.dateConfidence, "server_reported_modified", "Last-Modified nao e data de publicacao");

    const tracking = await trackAppearancesAcrossWeb({ type: "image", imageUrl: assetUrl }, { knownUrls: [pageUrl], fetchFn: mockFetch });
    assert.strictEqual(tracking.appearances.length, 1);
    assert.strictEqual(tracking.appearances[0].matchType, "source_page", "pagina de captura nao e correspondencia");
    assert.strictEqual(tracking.appearances[0].relevanceScore, 0);
    assert.strictEqual(tracking.appearances[0].dateConfidence, "archive_page_snapshot", "Wayback da pagina rotulado como captura da pagina");
    assert.strictEqual(tracking.provenanceProof, undefined, "pagina de captura nao define a data mais antiga do ativo");
    assert.ok(tracking.unavailable.some((u) => u.field === "google_lens"));

    const honest = synthesizeNexusDossierV2({
      target: { type: "image", primaryUrl: assetUrl, fingerprints: {} },
      appearances: tracking.appearances,
      unavailable: tracking.unavailable,
      provenanceProof: tracking.provenanceProof,
      durationMs: 10,
    });
    assert.strictEqual(honest.stats.totalAppearancesFound, 0, "zero aparicoes externas sem chaves");
    assert.strictEqual(honest.originProvenance.dateConfidenceLevel, "indeterminate");
    assert.strictEqual(honest.stats.auditStatus, "partial_unverified");
    assert.ok(!/zero alucina/i.test(honest.markdownExecutiveReport), "relatorio nao se autocertifica");
    assert.ok(honest.markdownExecutiveReport.includes("Página de origem da captura"));
    assert.ok(honest.timelineOfAppearances.every((e) => e.sourceType !== "origin"), "pagina de captura nao vira origem na linha do tempo");

    const assetArchived = (async (url: string) => {
      if (url.startsWith("https://web.archive.org/cdx") && url.includes(encodeURIComponent(assetUrl))) {
        return {
          ok: true,
          status: 200,
          json: async () => [["timestamp", "original"], ["20120505000000", assetUrl]],
        } as any;
      }
      return mockFetch(url);
    }) as unknown as typeof fetch;
    const withAsset = await trackAppearancesAcrossWeb({ type: "image", imageUrl: assetUrl }, { knownUrls: [pageUrl], fetchFn: assetArchived });
    assert.strictEqual(withAsset.provenanceProof?.confidence, "verified_archive", "captura da URL do proprio ativo e a unica verified_archive");
    assert.strictEqual(withAsset.provenanceProof?.earliestDate, "2012-05-05T00:00:00.000Z");
    console.log("      OK: pagina de captura, Last-Modified e Wayback rotulados pela origem real.");
  }

  console.log("\nTodos os testes da Engine de Dossie v2 passaram com sucesso (6/6)!\n");
}

runTests().catch((err) => {
  console.error("Falha nos testes de Dossie v2:", err);
  process.exit(1);
});
