# Nexus Extractor Pro

**A Chrome extension that finds and downloads the media on a page, and investigates where each image came from.**

English · [Português](README.pt-BR.md) · [Español](README.es.md)

![The Nexus panel open over a sample page, with eight images found and three selected for download](docs/readme/extension.webp)

*The real extension on a sample page with generated illustrations. The interface is in Brazilian Portuguese.*

**[Try the interactive demo](https://full-stack-ai-portfolio.vercel.app/projects?p=nexus)** · [Specification](SPEC.md) · [Audit reports](audit/reports)

Built with TypeScript, React, Chrome Manifest V3, Express, Vercel AI SDK, Zod, Langfuse and Promptfoo.

## The problem

Images travel without an author or a date. Whoever publishes one without checking can credit the wrong person or tell the wrong story.

Nexus is for designers, journalists and researchers who work with visual references. It solves the boring half, which is collecting the files, and helps with the hard half, which is finding out where they came from.

## How it works

1. **Open any page and press `Alt+X`.** The panel lists images, videos, GIFs and SVGs, including those inside frames from other sites.
2. **Pick what you want.** Download a file, a ZIP or a CSV with the list. None of this needs AI.
3. **Ask where an image came from.** A local server looks for the same file on Wikimedia Commons and the Internet Archive, and reads the source page. Google Lens through SerpApi is optional.
4. **Read the report.** It shows what was proven, with the source, and lists what could not be obtained and why.

<p align="center"><img src="docs/readme/report.webp" width="560" alt="The report for an image with no matches. It says that no external appearance was found and lists the sources that were unavailable"></p>

*A real report with no matches and no AI configured. It says so instead of filling the gap.*

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture-dark.svg">
  <img alt="The extension sends a task to a local server. It checks the request, looks in the cache and tries models from cheapest to most expensive. If all fail it answers 503. The report separates what was proven from what is missing." src="docs/readme/architecture.svg">
</picture>

The model chain above is the policy set in `.env.example`, which uses only free models. Without it, paid models on Groq join the chain. When Chrome offers built-in AI, the panel can use it and skip the server.

## Design decisions

| Decision | Why | What it costs |
| :-- | :-- | :-- |
| Routes ask for a task, a gateway picks the model | Changing provider is a change in one catalog file. The rest of the code does not know which model answered. | One more layer to follow when debugging. |
| Cheapest suitable model first | A small free model handles a summary. In my image test, the free model was right where a paid one was wrong. | Free tiers have a daily limit, so the chain needs alternatives. |
| Fail out loud | When no model answers, the API returns 503 with the reason. No route returns made-up data. | People see an error where others show a guess. |
| The server runs on your computer | Your pages and keys stay with you. | You have to start it. The extension alone only collects and downloads. |
| Reverse search in your own browser | Lens, TinEye, Yandex and Bing open in tabs, and you import the results with a click. The server does not query them. | It takes a few clicks. |

## Patterns in the code

| Pattern | Where |
| :-- | :-- |
| Gateway with ports and adapters | [`src/services/llm/gateway.ts`](src/services/llm/gateway.ts), [`providers.ts`](src/services/llm/providers.ts) |
| Fallback chain with a circuit breaker per model | [`gateway.ts`](src/services/llm/gateway.ts) (`classifyError`, `generate`) |
| Model catalog with price and abilities | [`src/services/llm/catalog.ts`](src/services/llm/catalog.ts) |
| Structured output validated with Zod | [`src/services/llm/schemas.ts`](src/services/llm/schemas.ts) |
| Versioned prompts, with page text marked as untrusted | [`src/services/llm/prompts.ts`](src/services/llm/prompts.ts) |
| SSRF guard that connects to the address it validated | [`src/services/security/urlGuard.ts`](src/services/security/urlGuard.ts) |
| One adapter per site for feeds and galleries | [`src/services/capture/socialAndMediaPlatformAdapters.ts`](src/services/capture/socialAndMediaPlatformAdapters.ts) |

## Where AI is used, and where it is not

**AI** summarizes, translates and describes an image. Everything it returns goes through a schema and a business rule. An empty answer, or one that copies the instruction, is dropped and the next model tries.

**Code** finds the media, downloads, converts, hashes, compares images, queries the archives and puts the report together. The page text enters the prompt marked as untrusted, against hidden instructions.

## How it was measured

Models, measured on 23 September 2026 with `npm run smoke:ai` and `npm run eval:llm`:

| Task | Model | Time | Cost | Result |
| :-- | :-- | --: | --: | :-- |
| Summary and translation | `lfm-2.5-2.6b:free` | ~1.7 s | US$ 0 | Faithful, resisted the injection |
| Image reading | `nex-n2.5-mini:free` | ~2.9 s | US$ 0 | Right: one square |
| Image reading, before | `qwen3.8-27b` on Groq | ~1.1 s | ~US$ 0.002 | Wrong: saw three squares |

It is a set of five cases, enough to choose a route and too small to rank models.

Image fingerprint, on 872 real images from Wikimedia Commons ([report](audit/evidence/phash/README.md)):

| The copy was | Recognized |
| :-- | --: |
| Resized to 50% | 99.9% |
| Recompressed as JPEG | 99.7% |
| Watermarked | 93.7% |
| Brightened by 20% | 92.4% |
| Cropped by 5% | 5.0% |

There were no false matches in 4,360 pairs of different images. Cropping is the weak spot, and a flipped or rotated copy is not recognized.

SVG cleanup, on 223 files: a median of 33.7% fewer bytes, with 98.2% looking the same after rendering ([report](audit/evidence/svg-integrity/README.md)).

`npm run lint`, `npm test` and `npm run build` passed on 1 January 2027. The suite has more than 950 checks and uses no network.

## Run it

You need Node 22.22 or newer and Chrome, Edge or Brave.

```bash
npm install
cp .env.example .env.local   # optional: add a free OpenRouter key for the AI features
npm run dev                  # server and site at http://localhost:3008
```

Load the extension:

1. Run `npm run build:extension`.
2. Open `chrome://extensions` and turn on developer mode.
3. Choose "Load unpacked" and select the `extension/` folder.

Check the server at <http://localhost:3008/api/health>. It shows which models are in the route. Ollama also works, with no key.

```bash
npm run lint
npm test
npm run eval:llm             # needs a model
```

## Known limits

- It installs in developer mode. It is not in the Chrome Web Store.
- A free OpenRouter key without credit allows 50 requests a day.
- A date on Wikimedia or the Internet Archive proves that the image existed by then. It does not prove when it was made.
- Streams with audio in a separate track cannot be joined into an MP4.
- The interface exists only in Portuguese.

## Project structure

```text
extension/                 Manifest V3 extension, with its build output
src/components/            panel, report, editor and site
src/services/llm/          model gateway
src/services/dossier/      evidence and the report
src/services/security/     URL guard and robots.txt
server.ts                  Express API
evals/                     Promptfoo cases
tests/                     unit, integration and browser tests
audit/                     audits and measured evidence
openspec/                  specifications
```

## License

This repository has no license file yet, so the default copyright applies. Built by [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/).
