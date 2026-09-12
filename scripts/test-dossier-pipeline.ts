import fetch from "node-fetch";

async function runTests() {
  console.log("🧪 Iniciando testes do Pipeline de Dossiê e Scraping...");

  // 1. Teste de Scraping de Fontes
  console.log("\n1️⃣ Testando endpoint /api/dossier/scrape-sources...");
  try {
    const scrapeResp = await fetch("http://localhost:3008/api/dossier/scrape-sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        urls: [
          "https://en.wikipedia.org/wiki/Resident_Evil_Zero",
          "https://github.com"
        ]
      })
    });

    if (scrapeResp.ok) {
      const data: any = await scrapeResp.json();
      console.log(`✅ Scraping executado com sucesso: ${data.scrapedCount} fontes raspadas, ${data.totalComments} citações/comentários.`);
      console.log(`   Título da 1ª fonte: ${data.sources[0]?.title}`);
    } else {
      console.error(`❌ Falha no scraping: HTTP ${scrapeResp.status}`);
    }
  } catch (err: any) {
    console.error("❌ Erro de conexão com /api/dossier/scrape-sources:", err.message);
  }

  // 2. Teste de Geração de Dossiê Completo
  console.log("\n2️⃣ Testando endpoint /api/dossier/generate com fontes integradas...");
  try {
    const dossierResp = await fetch("http://localhost:3008/api/dossier/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageUrl: "https://images.unsplash.com/photo-1542751371-adc38448a05e",
        title: "Setup Gamer e Periféricos",
        dimensions: "1920x1080",
        sources: ["https://en.wikipedia.org/wiki/Computer_mouse"]
      })
    });

    if (dossierResp.ok) {
      const dossier: any = await dossierResp.json();
      console.log("✅ Dossiê gerado com sucesso:");
      console.log(`   - Entidade: ${dossier.entityName}`);
      console.log(`   - Categoria: ${dossier.category}`);
      console.log(`   - Linha do tempo: ${dossier.provenanceTimeline?.length || 0} marcos`);
      console.log(`   - Comentários minerados: ${dossier.curatedComments?.length || 0}`);
      console.log(`   - Perfis de audiência: ${dossier.audienceProfiles?.length || 0}`);
      console.log(`   - Sentimento dominante: ${dossier.publicSentimentSummary?.dominantSentiment}`);
      console.log(`   - Markdown disponível: ${Boolean(dossier.markdownDossier)}`);
    } else {
      console.error(`❌ Falha na geração do dossiê: HTTP ${dossierResp.status}`);
    }
  } catch (err: any) {
    console.error("❌ Erro de conexão com /api/dossier/generate:", err.message);
  }
}

runTests();
