import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const currentDir = typeof __dirname !== "undefined" ? __dirname : (typeof import.meta !== "undefined" && import.meta.url ? path.dirname(fileURLToPath(import.meta.url)) : process.cwd());

const PORT = Number(process.env.PORT) || 3008;

let aiClient: GoogleGenAI | null = null;
function getAI(): GoogleGenAI | null {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (key && key !== "MY_GEMINI_API_KEY") {
      aiClient = new GoogleGenAI({ apiKey: key });
    }
  }
  return aiClient;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "15mb" }));

  // API: Health Check
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      version: "6.5.0",
      timestamp: new Date().toISOString(),
      aiEnabled: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"),
    });
  });

  // API: Media Proxy (CORS bypass for web simulation download & blob inspection)
  app.get("/api/proxy-media", async (req, res) => {
    const mediaUrl = req.query.url as string;
    if (!mediaUrl) {
      return res.status(400).json({ error: "Missing 'url' query parameter" });
    }

    try {
      const response = await fetch(mediaUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
      });

      if (!response.ok) {
        return res.status(response.status).json({ error: `Failed to fetch remote media: ${response.statusText}` });
      }

      const contentType = response.headers.get("content-type") || "application/octet-stream";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("Access-Control-Allow-Origin", "*");

      const arrayBuffer = await response.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Failed to proxy media" });
    }
  });

  // API: Gemini AI Multimodal Media Analysis (Vision, Palette, Tags, Image-to-Prompt)
  app.post("/api/ai-analyze", async (req, res) => {
    const { imageUrl, title } = req.body;
    if (!imageUrl) {
      return res.status(400).json({ error: "imageUrl is required" });
    }

    const ai = getAI();

    // Helper: Generate rich contextual fallback heuristics if Gemini is unavailable
    const generateHeuristicData = (url: string, contextTitle?: string) => {
      const filename = url.split("/").pop()?.split("?")[0] || "media";
      const cleanName = decodeURIComponent(filename).replace(/[-_]/g, " ").replace(/\.[a-zA-Z0-9]+$/, "");
      const subject = contextTitle || cleanName || "Asset visual web";

      return {
        success: true,
        source: "local-heuristic",
        caption: `Mídia capturada de ${subject} (${filename})`,
        category: "Fotografia & Curadoria Web",
        tags: ["alta-resolução", "curadoria", "fotografia", "web-asset", "nexus-pro", "design"],
        palette: ["#1e293b", "#0ea5e9", "#f8fafc", "#64748b", "#0284c7"],
        detectedObjects: ["sujeito principal", "fundo de cena", "elementos de iluminação"],
        imageToPrompt: {
          midjourney: `Cinematic professional shot of ${subject}, ultra-detailed composition, sharp focus, natural volumetric lighting, 8k resolution, photorealistic, color graded --ar 16:9 --v 6.0 --style raw`,
          flux: `A high-fidelity, aesthetically striking capture of ${subject}. Hyper-detailed textures, elegant depth of field, studio-quality lighting with balanced chromatic tones, cinematic atmosphere, 8k mastery.`,
        },
      };
    };

    if (!ai) {
      return res.json(generateHeuristicData(imageUrl, title));
    }

    try {
      let imageBuffer: Buffer | null = null;
      let mimeType = "image/jpeg";

      // 1. Fetch or parse image data
      if (imageUrl.startsWith("data:image/")) {
        const matches = imageUrl.match(/^data:([a-zA-Z0-9/+]+);base64,(.+)$/);
        if (matches) {
          mimeType = matches[1];
          imageBuffer = Buffer.from(matches[2], "base64");
        }
      } else if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
        try {
          const fetchResp = await fetch(imageUrl, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            },
            signal: AbortSignal.timeout(8000),
          });
          if (fetchResp.ok) {
            const fetchedMime = fetchResp.headers.get("content-type");
            if (fetchedMime && fetchedMime.startsWith("image/")) {
              mimeType = fetchedMime.split(";")[0];
            }
            const arrBuf = await fetchResp.arrayBuffer();
            imageBuffer = Buffer.from(arrBuf);
          }
        } catch {
          // If remote fetch fails (e.g. CORS/hotlink protection), fallback to text analysis
        }
      } else if (imageUrl.startsWith("/")) {
        // Local public file
        const localPath = path.join(process.cwd(), "public", imageUrl.replace(/^\//, ""));
        if (fs.existsSync(localPath)) {
          imageBuffer = fs.readFileSync(localPath);
          const ext = path.extname(localPath).toLowerCase();
          if (ext === ".png") mimeType = "image/png";
          else if (ext === ".webp") mimeType = "image/webp";
          else if (ext === ".gif") mimeType = "image/gif";
        }
      }

      const promptText = `Você é o motor de visão computacional e inteligência criativa do Nexus Extractor Pro.
Analise detalhadamente esta imagem capturada da web (Contexto/Título informado: "${title || "Asset Web"}").
Identifique o assunto principal, o estilo estético, a iluminação, os elementos de composição e as cores predominantes.

Responda ESTRITAMENTE em formato JSON válido, sem qualquer texto adicional fora do JSON, seguindo exatamente esta estrutura:
{
  "caption": "descrição concisa e precisa em português do conteúdo da imagem (máx 15 palavras)",
  "category": "uma categoria contextualizada (ex: Arte Digital, Fotografia, Produto E-commerce, Design UI/Web, Moda, Arquitetura, Meme/GIF, Tecnologia)",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5", "tag6"],
  "palette": ["#HEX1", "#HEX2", "#HEX3", "#HEX4", "#HEX5"],
  "detectedObjects": ["objeto1", "objeto2", "objeto3"],
  "imageToPrompt": {
    "midjourney": "prompt detalhado em inglês descrevendo o assunto, enquadramento, estilo artístico, lente, iluminação e parâmetros: --ar 16:9 --v 6.0 --style raw",
    "flux": "prompt descritivo cinematográfico em linguagem natural em inglês otimizado para os modelos Flux.1 e SDXL"
  }
}`;

      let contentPayload: any;
      if (imageBuffer && imageBuffer.length > 0) {
        contentPayload = [
          {
            inlineData: {
              data: imageBuffer.toString("base64"),
              mimeType: mimeType,
            },
          },
          { text: promptText },
        ];
      } else {
        contentPayload = `${promptText}\n\nNota: Analise com base na URL da imagem: ${imageUrl}`;
      }

      const startTime = Date.now();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: contentPayload,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      });
      const latencyMs = Date.now() - startTime;

      let parsed: any = {};
      try {
        const responseText = response.text || "{}";
        parsed = JSON.parse(responseText);
      } catch (parseErr) {
        const responseText = response.text || "{}";
        const cleanJson = responseText.replace(/```json/g, "").replace(/```/g, "").trim();
        parsed = JSON.parse(cleanJson);
      }

      // LLMOps / Langfuse Tracing Structured Metric Log
      const tracePayload = {
        traceName: "nexus-multimodal-media-analysis",
        model: "gemini-2.5-flash",
        latencyMs,
        tokenUsage: response.usageMetadata || null,
        schemaValid: Boolean(parsed.caption && parsed.palette && parsed.imageToPrompt),
        timestamp: new Date().toISOString(),
      };
      console.log(`[LLMOps Trace]`, JSON.stringify(tracePayload));

      res.json({
        success: true,
        source: "gemini-2.5-flash",
        latencyMs,
        caption: parsed.caption || "Mídia analisada via Nexus AI",
        category: parsed.category || "Fotografia / Mídia Web",
        tags: Array.isArray(parsed.tags) ? parsed.tags : ["web-asset", "nexus-pro"],
        palette: Array.isArray(parsed.palette) ? parsed.palette : ["#0ea5e9", "#1e293b", "#f8fafc"],
        detectedObjects: Array.isArray(parsed.detectedObjects) ? parsed.detectedObjects : [],
        imageToPrompt: parsed.imageToPrompt || {
          midjourney: `Cinematic capture of ${title || "subject"}, ultra-detailed, photorealistic --ar 16:9 --v 6.0`,
          flux: `A high-quality image of ${title || "subject"}, fine details, balanced lighting.`,
        },
        trace: tracePayload,
      });
    } catch (err: any) {
      console.error("[LLMOps Error] Erro na análise multimodal Gemini:", err);
      res.json(generateHeuristicData(imageUrl, title));
    }
  });

  // Vite middleware in dev; static file serving in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nexus Extractor Pro server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
