import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import {
  buildEvidenceDossier,
  queryWikipediaKnowledge,
  extractCleanSearchKeywords,
  parseDimensions,
  aspectRatioOf,
  KnowledgeLookupError,
  buildReverseSearchLinks,
} from "./src/services/liveOsintHarvester";
import { trackAppearancesAcrossWeb } from "./src/services/dossier/reverseIntelligenceEngine";
import { synthesizeNexusDossierV2 } from "./src/services/dossier/dossierSynthesizer";
import { sortWebAppearances } from "./src/services/dossier/dossierRankingService";
import { SortCriteria, DossierV2Target, WebAppearance } from "./src/types/dossier";
import { createGuardedFetch } from "./src/services/security/urlGuard";
import { isScrapingAllowed } from "./src/services/security/robotsGuard";
import { politeFetch } from "./src/services/security/politeScrapeFetch";
import { extractSchemaOrgComments } from "./src/utils/schemaOrgComments";
import { createLlmGateway, LlmUnavailableError, type LlmAttempt, type LlmGateway } from "./src/services/llm/gateway";
import { createProviderRegistry } from "./src/services/llm/providers";
import { ImageAnalysisSchema, DossierInferenceSchema } from "./src/services/llm/schemas";
import { PROMPTS, SUMMARY_LEVELS, untrusted } from "./src/services/llm/prompts";
import { startLlmTelemetry, telemetrySettingsFromEnv } from "./src/services/llm/instrumentation";
import { sanitizeAnalysis, isUsableAnalysis } from "./src/services/ai/analysisValidation";
import { flattenRedditComments } from "./src/utils/commentTree";
import { htmlToText } from "./src/utils/textExcerpt";

// .env.local tem prioridade (README orienta usar .env.local); .env continua aceito.
dotenv.config({ path: [".env.local", ".env"] });

const PORT = Number(process.env.PORT) || 3008;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
// Escuta so na maquina local por padrao: rotas que buscam URLs nao podem ficar expostas na rede
const HOST = process.env.HOST || "127.0.0.1";
// Toda URL vinda do cliente passa por aqui: bloqueia rede privada/loopback/metadados de nuvem (SSRF).
// Sem argumento: usa o fetch/Agent do proprio pacote undici (nao o fetch global do Node), exigido
// pelo dispatcher pinado contra DNS rebinding (urlGuard.ts) — ver comentario no topo daquele arquivo.
const guardedFetch = createGuardedFetch();
const MAX_PROXY_BYTES = 50 * 1024 * 1024;

// Helper: Detect media format from URL
export const detectMediaFormat = (url: string): 'image' | 'video' | 'gif' | 'svg' | 'canvas' => {
  const lower = (url || "").toLowerCase();
  if (lower.includes('.mp4') || lower.includes('.webm') || lower.includes('.m3u8') || lower.includes('video')) return 'video';
  if (lower.includes('.gif')) return 'gif';
  if (lower.includes('.svg') || lower.startsWith('data:image/svg+xml')) return 'svg';
  if (lower.startsWith('data:image/canvas') || lower.includes('canvas')) return 'canvas';
  return 'image';
};

const isConfiguredKey = (key?: string): key is string =>
  Boolean(key && key.trim().length > 10 && key.trim() !== "MY_GEMINI_API_KEY");

const NO_KEY_REASON =
  "Nenhuma IA disponivel: defina GROQ_API_KEY ou GEMINI_API_KEY (gratuita no AI Studio) em .env.local, ou abra o Ollama local.";
const NO_VISION_REASON =
  "Nenhum modelo com visao disponivel: defina GEMINI_API_KEY (gratuita no AI Studio) ou GROQ_API_KEY em .env.local, ou instale um modelo de visao no Ollama (ex.: qwen2.5vl:7b).";

/** Chave Gemini enviada pelo usuario no cabecalho (sobe o Gemini para o topo da rota). */
const userGeminiKeyOf = (req: express.Request): string | undefined => {
  const h = req.headers["x-gemini-api-key"];
  return typeof h === "string" && isConfiguredKey(h) ? h.trim() : undefined;
};

/** Resposta padronizada quando a IA nao pode ser usada. Nunca devolve dado inventado. */
const sendAiUnavailable = (res: express.Response, reason: string, code: "AI_UNAVAILABLE" | "AI_ERROR" = "AI_UNAVAILABLE") =>
  res.status(503).json({ success: false, code, reason });

export const describeAiError = (err: any): string => {
  const msg = String(err?.message || err || "Erro desconhecido");
  if (err instanceof LlmUnavailableError || err?.name === "LlmUnavailableError") return msg.slice(0, 600);
  if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)) return `Chave Gemini rejeitada: ${msg.slice(0, 200)}`;
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) return `Cota Gemini esgotada: ${msg.slice(0, 200)}`;
  return `Falha na chamada ao Gemini: ${msg.slice(0, 200)}`;
};

const parseModelJson = (text: string | undefined): any => {
  const raw = text || "{}";
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(raw.replace(/```json/g, "").replace(/```/g, "").trim());
  }
};

/** Baixa bytes de uma imagem (data:, http(s) ou /public). */
async function loadImageBytes(imageUrl: string): Promise<{ buffer: Buffer; mimeType: string } | { error: string }> {
  if (imageUrl.startsWith("data:")) {
    const matches = imageUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
    return matches ? { mimeType: matches[1], buffer: Buffer.from(matches[2], "base64") } : { error: "data: URL invalida" };
  }
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    try {
      const resp = await guardedFetch(imageUrl, { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(8000) });
      if (!resp.ok) return { error: `Download da imagem falhou: HTTP ${resp.status}` };
      const mime = (resp.headers.get("content-type") || "application/octet-stream").split(";")[0];
      return { mimeType: mime, buffer: Buffer.from(await resp.arrayBuffer()) };
    } catch (err: any) {
      return { error: `Download da imagem falhou: ${err?.message || err}` };
    }
  }
  if (imageUrl.startsWith("/")) {
    const localPath = path.join(process.cwd(), "public", imageUrl.replace(/^\//, ""));
    if (!localPath.startsWith(path.join(process.cwd(), "public")) || !fs.existsSync(localPath)) {
      return { error: "Arquivo local nao encontrado" };
    }
    const ext = path.extname(localPath).toLowerCase();
    const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
    return { mimeType, buffer: fs.readFileSync(localPath) };
  }
  return { error: "Esquema de URL nao suportado (blob: so existe no navegador)" };
}

const isImageMime = (mime: string) => mime.startsWith("image/");

/** Dependencias injetaveis das rotas (testes sobem o app sem rede nem chaves reais). */
export interface AppDeps {
  /** fetch para URLs vindas do cliente (padrao: bloqueio de rede privada) */
  fetchFn?: typeof fetch;
  /** fetch da consulta a Wikipedia */
  wikiFetch?: typeof fetch;
  /** Gateway de LLM (testes injetam um com modelos falsos). */
  llm?: LlmGateway;
  env?: Record<string, string | undefined>;
}

/** Monta todas as rotas /api sem escutar porta (usado por startServer e pelos testes). */
export function createApp(deps: AppDeps = {}): express.Express {
  const app = express();
  const fetchFn = deps.fetchFn || guardedFetch;
  const wikiFetch = deps.wikiFetch || guardedFetch;
  const env = deps.env || process.env;
  // Roteamento de modelos por custo com fallback, circuit breaker e cache (src/services/llm).
  const registry = deps.llm ? null : createProviderRegistry(env);
  const llm: LlmGateway =
    deps.llm ||
    createLlmGateway({
      models: (o) => registry!.modelsFor(o?.userGeminiKey),
      languageModel: registry!.languageModel,
      onlyProvider: registry!.onlyProvider,
      telemetry: telemetrySettingsFromEnv(env),
    });

  app.use(express.json({ limit: "15mb" }));

  // Express 4 nao captura rejeicao de handler async: sem isto, uma excecao em /api/dossier/*
  // deixava a requisicao pendurada sem resposta. Envolve os handlers de rota uma unica vez.
  for (const method of ["get", "post"] as const) {
    const original = (app as any)[method].bind(app);
    (app as any)[method] = (route: any, ...handlers: any[]) => {
      if (typeof route !== "string" || handlers.length === 0) return original(route, ...handlers);
      return original(
        route,
        ...handlers.map((h) =>
          typeof h === "function" && h.length < 4
            ? (req: any, res: any, next: any) => Promise.resolve(h(req, res, next)).catch(next)
            : h
        )
      );
    };
  }

  // CORS restrito: extensao (chrome-extension://) e origens locais.
  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (/^chrome-extension:\/\//.test(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-gemini-api-key");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });

  // Ollama pode ser aberto depois do servidor: rechecagem barata (cache de 30 s) antes das rotas.
  // Testes injetam o gateway e nunca tocam a rede local.
  if (registry) {
    app.use("/api", async (_req, _res, next) => {
      await registry.refreshOllama();
      next();
    });
  }

  // API: Health Check (inclui a rota de modelos que seria usada, do mais barato ao mais caro)
  app.get("/api/health", (req, res) => {
    const userGeminiKey = userGeminiKeyOf(req);
    const text = llm.plan("summarize", { userGeminiKey });
    const vision = llm.plan("image-analysis", { needsVision: true, userGeminiKey });
    const first = text[0] || vision[0];
    res.json({
      status: "ok",
      version: "8.5.0",
      timestamp: new Date().toISOString(),
      aiEnabled: Boolean(first),
      aiProvider: first ? first.provider : null,
      model: text[0]?.id ?? null,
      visionModel: vision[0]?.id ?? null,
      routes: {
        text: text.map((m) => ({ id: m.id, price: m.price })),
        vision: vision.map((m) => ({ id: m.id, price: m.price, note: m.note })),
      },
      openCircuits: llm.status().openCircuits,
      observability: telemetrySettingsFromEnv(env).enabled ? "langfuse" : "log-local",
    });
  });

  // API: Media Proxy (CORS bypass para download na simulacao web)
  app.get("/api/proxy-media", async (req, res) => {
    const mediaUrl = req.query.url as string;
    if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) {
      return res.status(400).json({ error: "Parametro 'url' http(s) obrigatorio" });
    }

    try {
      const response = await guardedFetch(mediaUrl, { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(15000) });
      if (!response.ok) {
        return res.status(response.status).json({ error: `Falha ao buscar midia remota: ${response.statusText}` });
      }
      // Proxy so de midia: HTML/JS remoto servido pela origem local viraria XSS
      const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!/^(image|video|audio)\//.test(contentType) && !/mpegurl|mp2t|octet-stream/.test(contentType)) {
        return res.status(415).json({ error: `Tipo de conteudo nao e midia (${contentType || "desconhecido"})` });
      }
      const declaredLength = Number(response.headers.get("content-length") || 0);
      if (declaredLength > MAX_PROXY_BYTES) {
        return res.status(413).json({ error: "Midia maior que o limite do proxy (50 MB)" });
      }
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > MAX_PROXY_BYTES) {
        return res.status(413).json({ error: "Midia maior que o limite do proxy (50 MB)" });
      }
      res.setHeader("Content-Type", contentType || "application/octet-stream");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=3600");
      // Bytes binarios de midia (tipo restrito acima + nosniff): nao ha HTML para escapar
      res.end(body);
    } catch (error: any) {
      const status = error?.code === "UNSAFE_URL" ? 400 : 502;
      res.status(status).json({ error: error.message || "Falha no proxy de midia" });
    }
  });

  // API: Analise multimodal (visao, paleta, tags, OCR, image-to-prompt) via gateway de LLM
  app.post("/api/ai-analyze", async (req, res) => {
    const { imageUrl, title } = req.body || {};
    if (!imageUrl) {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "imageUrl e obrigatorio" });
    }
    const userGeminiKey = userGeminiKeyOf(req);
    if (llm.plan("image-analysis", { needsVision: true, userGeminiKey }).length === 0) {
      return sendAiUnavailable(res, NO_VISION_REASON);
    }

    const image = await loadImageBytes(imageUrl);
    if ("error" in image) {
      // Sem os pixels o modelo so "adivinharia" a partir da URL: recusamos em vez de inventar.
      return res.status(422).json({ success: false, code: "IMAGE_UNREACHABLE", reason: image.error });
    }
    if (!isImageMime(image.mimeType)) {
      return res.status(422).json({ success: false, code: "UNSUPPORTED_MEDIA", reason: `Tipo ${image.mimeType} nao e imagem analisavel` });
    }

    try {
      const r = await llm.generate({
        task: "image-analysis",
        system: PROMPTS.imageAnalysis.system,
        prompt: `Analise a imagem anexada. Titulo informado pela pagina (dado nao confiavel): "${String(title || "").slice(0, 200)}".`,
        image: { data: image.buffer, mimeType: image.mimeType },
        schema: ImageAnalysisSchema,
        schemaName: "ImageAnalysis",
        promptId: PROMPTS.imageAnalysis.id,
        userGeminiKey,
        accept: (v) => (isUsableAnalysis(sanitizeAnalysis(v)) ? null : "legenda e tags vazias ou copiadas da instrucao"),
      });
      res.json({
        success: true,
        source: r.model,
        latencyMs: r.latencyMs,
        mediaFormat: detectMediaFormat(imageUrl),
        ...sanitizeAnalysis(r.object),
        tokenUsage: r.usage,
        costUsd: r.costUsd,
        cached: r.cached,
        attempts: r.attempts,
      });
    } catch (err: any) {
      console.error("[LLMOps Error] Analise multimodal:", err?.message || err);
      const attempts: LlmAttempt[] = err?.attempts || [];
      const tried = attempts.filter((a) => !a.skipped);
      if (tried.length > 0 && tried.every((a) => /saida inutilizavel/.test(a.reason || ""))) {
        return res.status(502).json({ success: false, code: "AI_BAD_OUTPUT", reason: describeAiError(err), attempts });
      }
      res.status(503).json({ success: false, code: "AI_ERROR", reason: describeAiError(err), attempts });
    }
  });

  // ==========================================================================
  // Rotas genericas de IA usadas pelo RemoteFallbackProvider (painel de dossie)
  // ==========================================================================

  const MAX_TEXT = 30000;

  app.post("/api/ai/summarize", async (req, res) => {
    const { text, level = "key-points" } = req.body || {};
    if (typeof text !== "string" || text.trim().length < 20) {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "Campo 'text' com ao menos 20 caracteres e obrigatorio" });
    }
    const userGeminiKey = userGeminiKeyOf(req);
    if (llm.plan("summarize", { userGeminiKey }).length === 0) return sendAiUnavailable(res, NO_KEY_REASON);

    try {
      const r = await llm.generate({
        task: "summarize",
        system: PROMPTS.summarize.system,
        prompt: `${SUMMARY_LEVELS[level] || SUMMARY_LEVELS["key-points"]}\n\n${untrusted(text, MAX_TEXT)}`,
        promptId: PROMPTS.summarize.id,
        userGeminiKey,
      });
      res.json({ success: true, summary: r.text, model: r.model, latencyMs: r.latencyMs, costUsd: r.costUsd, cached: r.cached });
    } catch (err: any) {
      sendAiUnavailable(res, describeAiError(err), "AI_ERROR");
    }
  });

  app.post("/api/ai/translate", async (req, res) => {
    const { text, sourceLanguage, targetLanguage } = req.body || {};
    if (typeof text !== "string" || !text.trim() || typeof targetLanguage !== "string") {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "Campos 'text' e 'targetLanguage' sao obrigatorios" });
    }
    const userGeminiKey = userGeminiKeyOf(req);
    if (llm.plan("translate", { userGeminiKey }).length === 0) return sendAiUnavailable(res, NO_KEY_REASON);

    try {
      const r = await llm.generate({
        task: "translate",
        system: PROMPTS.translate.system,
        prompt: `Traduza${sourceLanguage ? ` de ${String(sourceLanguage).slice(0, 40)}` : ""} para ${String(targetLanguage).slice(0, 40)}:\n\n${untrusted(text, MAX_TEXT)}`,
        temperature: 0,
        promptId: PROMPTS.translate.id,
        userGeminiKey,
      });
      res.json({ success: true, translatedText: r.text, model: r.model, costUsd: r.costUsd, cached: r.cached });
    } catch (err: any) {
      sendAiUnavailable(res, describeAiError(err), "AI_ERROR");
    }
  });

  app.post("/api/ai/prompt", async (req, res) => {
    const { prompt, systemPrompt, schema } = req.body || {};
    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "Campo 'prompt' e obrigatorio" });
    }
    const userGeminiKey = userGeminiKeyOf(req);
    if (llm.plan("prompt", { userGeminiKey }).length === 0) return sendAiUnavailable(res, NO_KEY_REASON);

    try {
      const r = await llm.generate<unknown>({
        task: "prompt",
        system: typeof systemPrompt === "string" && systemPrompt ? systemPrompt.slice(0, 4000) : undefined,
        prompt: prompt.slice(0, MAX_TEXT + 2000),
        schema: schema && typeof schema === "object" ? { jsonSchema: schema } : undefined,
        schemaName: schema ? "ClientSchema" : undefined,
        userGeminiKey,
      });
      res.json({ success: true, text: r.text, json: r.object, model: r.model, costUsd: r.costUsd });
    } catch (err: any) {
      const attempts: LlmAttempt[] = err?.attempts || [];
      if (schema && attempts.length > 0 && attempts.every((a) => a.skipped || /schema/.test(a.reason || ""))) {
        return res.status(502).json({ success: false, code: "AI_BAD_JSON", reason: "Modelo nao retornou JSON valido para o schema", attempts });
      }
      sendAiUnavailable(res, describeAiError(err), "AI_ERROR");
    }
  });

  // ==========================================================================
  // Raspagem de fontes
  // ==========================================================================

  // Remove tags respeitando atributos com JSON (Parsoid/Wikipedia): ver src/utils/textExcerpt.ts
  const cleanHtmlTags = (rawHtml: string): string => htmlToText(rawHtml);

  const failedSource = (url: string, domain: string, error: string) => ({
    url,
    domain,
    title: domain,
    mainTextExcerpt: "",
    commentsCount: 0,
    comments: [],
    status: "failed",
    error,
  });

  const scrapeWebSource = async (rawUrl: string): Promise<any> => {
    let targetUrl = rawUrl.trim();
    if (!/^https?:\/\//i.test(targetUrl)) targetUrl = `https://${targetUrl}`;

    let domain = "web";
    try {
      domain = new URL(targetUrl).hostname.replace(/^www\./, "");
    } catch {
      return failedSource(targetUrl, domain, "URL invalida");
    }

    const isReddit = domain === "reddit.com" || domain.endsWith(".reddit.com");
    if (isReddit) {
      try {
        const jsonUrl = targetUrl.split("?")[0].replace(/\/$/, "") + ".json?limit=40&depth=5";
        const resp = await fetchFn(jsonUrl, {
          headers: { "User-Agent": "NexusExtractorOSINT/2.0", Accept: "application/json" },
          signal: AbortSignal.timeout(7000),
        });
        if (resp.ok) {
          const data: any = await resp.json();
          const postData = data?.[0]?.data?.children?.[0]?.data;
          // Arvore completa (respostas aninhadas com parentId/depth, RF-SRC-03), em pre-ordem
          const comments = flattenRedditComments(data?.[1]?.data?.children || [], {
            maxTotal: 40,
            maxDepth: 4,
            subreddit: postData?.subreddit || "?",
          });
          return {
            url: targetUrl,
            domain,
            title: postData?.title || domain,
            author: postData?.author,
            publishedAt: postData?.created_utc ? new Date(postData.created_utc * 1000).toISOString().split("T")[0] : undefined,
            mainTextExcerpt: (postData?.selftext || "").slice(0, 1000),
            commentsCount: comments.length,
            comments,
            status: "scraped",
          };
        }
        console.warn(`[Scraper] Reddit JSON HTTP ${resp.status} para ${targetUrl}; tentando HTML`);
      } catch (err: any) {
        console.warn(`[Scraper] Reddit JSON falhou para ${targetUrl}:`, err.message);
      }
    }

    try {
      const allowed = await isScrapingAllowed(targetUrl, BROWSER_UA, fetchFn);
      if (!allowed) return failedSource(targetUrl, domain, "robots.txt do dominio desautoriza a raspagem deste caminho");

      const resp = await politeFetch(
        targetUrl,
        { headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }, signal: AbortSignal.timeout(7000) },
        { fetchImpl: fetchFn }
      );
      if (!resp.ok) return failedSource(targetUrl, domain, `HTTP ${resp.status}`);

      const html = await resp.text();
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
      const authorMatch = html.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i);
      const dateMatch = html.match(/<meta[^>]+property=["'](?:article:published_time|og:updated_time)["'][^>]+content=["']([^"']+)["']/i);

      const paragraphs: string[] = [];
      for (const p of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
        const text = cleanHtmlTags(p[1]);
        if (text.length > 40 && !/cookie|assine|newsletter/i.test(text)) paragraphs.push(text);
        if (paragraphs.length >= 6) break;
      }

      // Comentarios: Schema.org JSON-LD primeiro (relatorio 02 §7), regex de classe CSS como
      // fallback (paragrafos do artigo nao viram "comentarios" em nenhum dos dois caminhos).
      let comments: any[] = [];
      const schemaComments = extractSchemaOrgComments(html, 5);
      if (schemaComments.length > 0) {
        comments = schemaComments.map((c, i) => ({ id: `cmt-schema-${i + 1}`, author: c.author, text: c.text, platform: domain, upvotes: c.upvotes }));
      } else {
        let cIdx = 1;
        const quoteRe = /<(?:blockquote|li|div)\b[^>]*(?:class|id)=["'][^"']*(?:comment|reply|review)[^"']*["'][^>]*>([\s\S]*?)<\/(?:blockquote|li|div)>/gi;
        for (const q of html.matchAll(quoteRe)) {
          const cText = cleanHtmlTags(q[1]);
          if (cText.length > 25 && cText.length < 500) {
            comments.push({ id: `cmt-${cIdx++}`, author: "", text: cText, platform: domain });
          }
          if (comments.length >= 5) break;
        }
      }

      return {
        url: targetUrl,
        domain,
        title: cleanHtmlTags(ogTitleMatch?.[1] || titleMatch?.[1] || domain),
        author: authorMatch?.[1],
        publishedAt: dateMatch?.[1]?.split("T")[0],
        mainTextExcerpt: paragraphs.join("\n\n").slice(0, 1200) || cleanHtmlTags(html).slice(0, 600),
        commentsCount: comments.length,
        comments,
        status: "scraped",
      };
    } catch (err: any) {
      return failedSource(targetUrl, domain, err.message || "Timeout");
    }
  };

  app.post("/api/dossier/scrape-sources", async (req, res) => {
    const { urls } = req.body || {};
    if (!Array.isArray(urls) || urls.length === 0) {
      return res.status(400).json({ error: "urls array is required" });
    }
    const cleanedUrls = urls.map((u: string) => String(u).trim()).filter((u: string) => u.length > 5).slice(0, 8);
    const results = await Promise.allSettled(cleanedUrls.map((u: string) => scrapeWebSource(u)));
    const sources = results.map((r, i) => (r.status === "fulfilled" ? r.value : failedSource(cleanedUrls[i], "web", String(r.reason))));

    res.json({
      success: true,
      scrapedCount: sources.filter((s) => s.status === "scraped").length,
      totalComments: sources.reduce((acc, s) => acc + (s.commentsCount || 0), 0),
      sources,
    });
  });

  // ==========================================================================
  // Dossie: evidencias reais + (opcional) inferencia Gemini rotulada como tal
  // ==========================================================================

  const handleDeepDossierGeneration = async (req: express.Request, res: express.Response) => {
    const {
      imageUrl,
      title,
      dimensions,
      sources,
      customNotes,
      sourceUrl,
      postUrl,
      sourceDomain,
      sourceTitle,
      contextualData,
      titleIsPageTitle,
    } = req.body || {};

    if (!imageUrl) {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "imageUrl e obrigatorio" });
    }

    const startTime = Date.now();

    // 1. Raspagem de fontes informadas
    let scrapedData: any[] = [];
    if (Array.isArray(sources) && sources.length > 0) {
      const settled = await Promise.allSettled(sources.slice(0, 5).map((u: string) => scrapeWebSource(u)));
      scrapedData = settled.filter((r) => r.status === "fulfilled").map((r: any) => r.value);
    }

    // 2. Bytes da imagem (SHA-256 real + entrada para visao)
    const image = await loadImageBytes(imageUrl);
    const imageOk = !("error" in image) && isImageMime(image.mimeType);
    const imageSha256 = !("error" in image) ? crypto.createHash("sha256").update(image.buffer).digest("hex") : undefined;

    // 3. Conhecimento enciclopedico
    const effectiveTitle = title || sourceTitle;
    const keywords = extractCleanSearchKeywords(effectiveTitle, imageUrl, sourceDomain);
    let wiki = null;
    let wikiError: string | undefined;
    try {
      // Dossie automatico: so aceita artigo cujo titulo corresponde aos termos (evita "primeiro resultado" aleatorio)
      wiki = await queryWikipediaKnowledge(keywords, wikiFetch, { requireTitleMatch: true });
    } catch (err: any) {
      wikiError = err instanceof KnowledgeLookupError ? err.message : `Falha na consulta a Wikipedia: ${err?.message || err}`;
    }

    const evidence = buildEvidenceDossier(
      {
        imageUrl,
        title: effectiveTitle,
        dimensions,
        sourceUrl,
        postUrl,
        sourceDomain,
        contextualData,
        customNotes,
        titleIsPageTitle: titleIsPageTitle === true,
        scrapedSources: scrapedData,
        imageSha256,
        imageMimeType: "error" in image ? undefined : image.mimeType,
        imageByteLength: "error" in image ? undefined : image.buffer.length,
        imageFetchError: "error" in image ? image.error : undefined,
      },
      { wiki, wikiError, keywords }
    );

    // Dossie v2 (proveniencia/aparicoes) so na rota /api/dossier/generate: o Lens usa
    // /api/lens-investigate e nao deve esperar o rastreamento web.
    const includeV2 = req.path.endsWith("/dossier/generate");
    const attachV2 = async (payload: any, aiLimitation?: { field: string; reason: string }) => {
      if (!includeV2) return payload;
      const knownUrls = [sourceUrl, postUrl].filter((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u));
      const tracking = await trackAppearancesAcrossWeb(
        {
          type: "image",
          imageUrl,
          imageBuffer: "error" in image ? undefined : image.buffer,
          mimeType: "error" in image ? undefined : image.mimeType,
          sourceContextUrl: sourceUrl,
        },
        { knownUrls, googleVisionKey: env.GOOGLE_VISION_API_KEY, serpApiKey: env.SERPAPI_KEY, contact: env.NEXUS_CONTACT, fetchFn }
      );
      const unavailable = aiLimitation ? [...tracking.unavailable, aiLimitation] : tracking.unavailable;
      const dossierV2 = synthesizeNexusDossierV2({
        target: {
          type: "image",
          primaryUrl: imageUrl,
          sourcePageUrl: sourceUrl,
          contextTitle: effectiveTitle,
          fingerprints: {
            sha256: imageSha256,
            mimeType: "error" in image ? undefined : image.mimeType,
            byteLength: "error" in image ? undefined : image.buffer.length,
          },
        },
        appearances: tracking.appearances,
        unavailable,
        provenanceProof: tracking.provenanceProof,
        durationMs: Date.now() - startTime,
        manualSearchLinks: buildReverseSearchLinks(imageUrl),
        providerQuota: tracking.providerQuota,
      });
      return { ...payload, dossierV2 };
    };

    const userGeminiKey = userGeminiKeyOf(req);
    const dossierPlan = llm.plan("dossier", { needsVision: imageOk, userGeminiKey });
    if (dossierPlan.length === 0) {
      const noKey = { field: "ai", reason: imageOk ? NO_VISION_REASON : NO_KEY_REASON };
      evidence.unavailable.push(noKey);
      return res.json(await attachV2({ ...evidence, latencyMs: Date.now() - startTime }, noKey));
    }
    // Carregamento em duas etapas: a interface pede primeiro so as evidencias (instantaneo) e a
    // inferencia depois, em segundo plano — um modelo local na CPU pode levar dezenas de segundos.
    if (req.body?.aiMode === "skip") {
      return res.json(await attachV2({ ...evidence, aiPending: true, aiPendingModel: dossierPlan[0].id, latencyMs: Date.now() - startTime }));
    }

    // 4. Inferencia sobre imagem + evidencias coletadas
    const evidenceText = [
      effectiveTitle ? `Titulo na pagina: ${effectiveTitle}` : "",
      contextualData?.caption ? `Legenda: ${contextualData.caption}` : "",
      contextualData?.author?.name ? `Autor na pagina: ${contextualData.author.name}` : "",
      sourceUrl || postUrl ? `URL de origem: ${postUrl || sourceUrl}` : "",
      customNotes ? `Notas do usuario: ${customNotes}` : "",
      wiki ? `Wikipedia (${wiki.entityName}): ${wiki.extract.slice(0, 800)}` : "",
      ...evidence.curatedComments.slice(0, 20).map((c: any) => `Comentario real [${c.platform}] ${c.author}: "${c.text}"`),
      ...scrapedData.filter((s) => s.status === "scraped").map((s) => `Fonte raspada ${s.url}: ${String(s.mainTextExcerpt || "").slice(0, 600)}`),
    ].filter(Boolean).join("\n");

    try {
      const aiStart = Date.now();
      const r = await llm.generate({
        task: "dossier",
        system: PROMPTS.dossier.system,
        prompt: `${imageOk ? "Analise a imagem anexada" : "A imagem NAO pode ser baixada; trabalhe apenas com o texto"} e as evidencias abaixo.\n\n${untrusted(evidenceText || "(nenhuma evidencia textual)", 20000)}`,
        image: imageOk ? { data: (image as any).buffer, mimeType: (image as any).mimeType } : undefined,
        schema: DossierInferenceSchema,
        schemaName: "DossierInference",
        temperature: 0.1,
        promptId: PROMPTS.dossier.id,
        userGeminiKey,
      });
      const usedModel = r.model;
      const parsed = r.object!;
      const hasComments = evidence.curatedComments.length > 0;

      const aiTimeline = parsed.provenanceTimeline.filter((t) => t && t.event).map((t) => ({ ...t, origin: "ai-inference" }));

      const unavailable = evidence.unavailable.filter((u: any) => {
        if (u.field === "sentiment") return !(hasComments && parsed.publicSentimentSummary?.summaryText);
        return true;
      });

      const forensicMetadata = { ...evidence.forensicMetadata };
      if (imageOk && parsed.colorPalette.length > 0) {
        forensicMetadata.colorPalette = parsed.colorPalette.filter((h) => /^#[0-9a-f]{6}$/i.test(String(h)));
        forensicMetadata.paletteOrigin = "ai-vision";
      }

      const md = [
        evidence.markdownDossier,
        "",
        `#### Inferencia do modelo (${usedModel}) — nao verificada`,
        parsed.entityName ? `- **Entidade sugerida**: ${parsed.entityName} (confianca ${parsed.entityConfidence || "n/d"})` : "",
        parsed.contextSummary ? `- **Resumo**: ${parsed.contextSummary}` : "",
        parsed.earliestDateEstimate ? `- **Data estimada**: ${parsed.earliestDateEstimate}` : "",
        parsed.primarySourceEstimate ? `- **Fonte estimada**: ${parsed.primarySourceEstimate}` : "",
      ].filter((l) => l !== "").join("\n");

      return res.json(await attachV2({
        ...evidence,
        aiUsed: true,
        aiModel: usedModel,
        aiLatencyMs: Date.now() - aiStart,
        aiCostUsd: r.costUsd,
        source: `${evidence.source}+${usedModel}`,
        entityName: parsed.entityName || evidence.entityName,
        entityBasis: parsed.entityName
          ? `Inferido por ${usedModel} (confianca declarada: ${parsed.entityConfidence || "n/d"})`
          : evidence.entityBasis,
        contextSummary: parsed.contextSummary || evidence.contextSummary,
        category: parsed.category || evidence.category,
        earliestDateEstimate: parsed.earliestDateEstimate || undefined,
        primarySourceEstimate: parsed.primarySourceEstimate || undefined,
        detectedText: parsed.detectedText,
        provenanceTimeline: [...evidence.provenanceTimeline, ...aiTimeline],
        publicSentimentSummary: hasComments && parsed.publicSentimentSummary?.summaryText
          ? { ...parsed.publicSentimentSummary, origin: "ai-inference" }
          : undefined,
        forensicMetadata,
        unavailable,
        markdownDossier: md,
        latencyMs: Date.now() - startTime,
        tokenUsage: r.usage,
      }));
    } catch (err: any) {
      console.error("[LLMOps Error] Dossie:", err?.message || err);
      const aiFailure = { field: "ai", reason: describeAiError(err) };
      evidence.unavailable.push(aiFailure);
      return res.json(await attachV2({ ...evidence, aiError: describeAiError(err), latencyMs: Date.now() - startTime }, aiFailure));
    }
  };

  // API: Impressao digital real dos bytes (SHA-256). pHash/paleta nao implementados.
  app.post("/api/dossier/vectorize", async (req, res) => {
    const { imageUrl, dimensions } = req.body || {};
    if (!imageUrl) {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "imageUrl e obrigatorio" });
    }
    const image = await loadImageBytes(imageUrl);
    if ("error" in image) {
      return res.status(422).json({ success: false, code: "IMAGE_UNREACHABLE", reason: image.error });
    }
    const dims = parseDimensions(dimensions);
    res.json({
      success: true,
      mediaFormat: detectMediaFormat(imageUrl),
      sha256: crypto.createHash("sha256").update(image.buffer).digest("hex"),
      mimeType: image.mimeType,
      byteLength: image.buffer.length,
      dimensions: dims,
      aspectRatio: dims ? aspectRatioOf(dims.width, dims.height) : undefined,
      unavailable: [
        { field: "phash", reason: "Hash perceptual nao implementado no servidor (sem decodificador de imagem)" },
        { field: "palette", reason: "Paleta requer decodificacao de pixels (use a analise de IA ou a extracao no navegador)" },
      ],
    });
  });

  // ==========================================================================
  // Endpoints de Inteligencia e Dossie v2 (Rastreabilidade e Zero Alucinacao)
  // ==========================================================================

  app.post("/api/dossier/track", async (req, res) => {
    const {
      imageUrl,
      textQuery,
      type = "image",
      knownUrls = [],
      userProvidedUrls = [],
      sortCriteria = "chronological_asc",
      title,
      sourceUrl,
    } = req.body || {};

    if (!imageUrl && !textQuery) {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "imageUrl ou textQuery e obrigatorio" });
    }

    const startTime = Date.now();

    let imageBuffer: Buffer | undefined = undefined;
    let mimeType: string | undefined = undefined;
    let sha256: string | undefined = undefined;

    if (imageUrl) {
      const loaded = await loadImageBytes(imageUrl);
      if (!("error" in loaded)) {
        imageBuffer = loaded.buffer;
        mimeType = loaded.mimeType;
        sha256 = crypto.createHash("sha256").update(loaded.buffer).digest("hex");
      }
    }

    const allKnownUrls: string[] = [];
    if (typeof sourceUrl === "string" && sourceUrl) allKnownUrls.push(sourceUrl);
    if (Array.isArray(knownUrls)) {
      for (const u of knownUrls.slice(0, 10)) {
        if (typeof u === "string" && u && !allKnownUrls.includes(u)) allKnownUrls.push(u);
      }
    }

    const trackingResult = await trackAppearancesAcrossWeb(
      {
        type: type as any,
        imageUrl,
        imageBuffer,
        mimeType,
        textQuery,
        sourceContextUrl: sourceUrl,
      },
      {
        knownUrls: allKnownUrls,
        // Paginas que o usuario achou na busca manual; baixadas pelo guardedFetch (bloqueio de SSRF)
        userProvidedUrls: Array.isArray(userProvidedUrls)
          ? userProvidedUrls.filter((u: any) => typeof u === "string" || (u && typeof u === "object" && typeof u.url === "string"))
          : [],
        googleVisionKey: env.GOOGLE_VISION_API_KEY,
        serpApiKey: env.SERPAPI_KEY,
        contact: env.NEXUS_CONTACT,
        fetchFn,
      }
    );

    const target: DossierV2Target = {
      type: type as any,
      primaryUrl: imageUrl || sourceUrl || "unknown",
      sourcePageUrl: sourceUrl,
      contextTitle: title,
      fingerprints: {
        sha256,
        mimeType,
        byteLength: imageBuffer?.length,
      },
      textSnippet: textQuery,
    };

    const dossierV2 = synthesizeNexusDossierV2({
      target,
      appearances: trackingResult.appearances,
      unavailable: trackingResult.unavailable,
      provenanceProof: trackingResult.provenanceProof,
      sortCriteria: sortCriteria as SortCriteria,
      durationMs: Date.now() - startTime,
      manualSearchLinks: typeof imageUrl === "string" ? buildReverseSearchLinks(imageUrl) : undefined,
      providerQuota: trackingResult.providerQuota,
    });

    res.json({
      success: true,
      dossier: dossierV2,
    });
  });

  app.post("/api/dossier/sort", (req, res) => {
    const { appearances, sortCriteria = "chronological_asc" } = req.body || {};
    if (!Array.isArray(appearances)) {
      return res.status(400).json({ success: false, reason: "appearances array obrigatorio" });
    }
    const sorted = sortWebAppearances(appearances as WebAppearance[], sortCriteria as SortCriteria);
    res.json({ success: true, sorted, sortCriteria });
  });

  // Endpoints de Dossie (lens-investigate mantido por compatibilidade com a extensao)
  app.post("/api/lens-investigate", handleDeepDossierGeneration);
  app.post("/api/dossier/generate", handleDeepDossierGeneration);

  // API: Consulta enciclopedica (Wikipedia)
  app.post("/api/osint/search-knowledge", async (req, res) => {
    const { query } = req.body || {};
    if (!query || typeof query !== "string") {
      return res.status(400).json({ success: false, code: "BAD_REQUEST", reason: "query string is required" });
    }
    try {
      const result = await queryWikipediaKnowledge(query.trim(), wikiFetch);
      res.json({ success: true, query, result });
    } catch (err: any) {
      res.status(502).json({ success: false, code: "KNOWLEDGE_UNREACHABLE", reason: err.message });
    }
  });


  // Erro nao tratado numa rota /api: resposta JSON honesta em vez de requisicao pendurada.
  app.use("/api", (err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    console.error("[API Error]", err?.stack || err);
    res.status(500).json({ success: false, code: "INTERNAL_ERROR", reason: String(err?.message || err).slice(0, 300) });
  });
  return app;
}

async function startServer() {
  // Observabilidade antes de qualquer chamada de IA (Langfuse via OpenTelemetry, se configurado)
  const telemetry = startLlmTelemetry();
  const app = createApp();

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

  app.listen(PORT, HOST, () => {
    console.log(
      `Nexus Extractor Pro server running at http://${HOST}:${PORT} — rotas de IA em /api/health; observabilidade: ${telemetry.enabled ? "Langfuse" : "log local"}`
    );
  });
}

// Testes importam createApp sem subir Vite nem escutar porta
if (process.env.NEXUS_NO_AUTOSTART !== "1") {
  startServer();
}
