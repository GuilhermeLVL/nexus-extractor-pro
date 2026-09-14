# Nexus Extractor Pro

Web app (React/Vite) + extensao Chrome MV3 (`extension/`) + servidor Express (`server.ts`, porta 3008).

## Executar localmente

Pre-requisito: Node.js.

1. `npm install`
2. Copie `.env.example` para `.env.local` e defina `GEMINI_API_KEY`.
3. `npm run dev` — servidor + app em http://localhost:3008
4. Verifique: `http://localhost:3008/api/health` deve mostrar `"aiEnabled": true`.

Sem chave o app continua funcionando, mas:
- `/api/ai-analyze` e `/api/ai/*` respondem **503 `AI_UNAVAILABLE`** (a UI mostra o motivo);
- o dossie traz somente evidencias reais (Wikipedia, pagina de origem, fontes raspadas) e lista em `unavailable` o que nao foi possivel obter.

Nenhuma rota devolve dados simulados quando a IA falha.

## Extensao

1. `npm run build:extension`
2. `chrome://extensions` → Modo do desenvolvedor → Carregar sem compactacao → pasta `extension/`
3. Mantenha `npm run dev` rodando: a extensao chama `http://localhost:3008`.

IA local do navegador (Chrome/Edge Built-in AI: `LanguageModel`, `Summarizer`, `Translator`, `LanguageDetector`) e usada quando disponivel; caso contrario o painel usa o servidor, se o modo "Local-First" estiver desligado.

## Testes

- `npm run lint` — TypeScript
- `npm test` — 7 suites unitarias e de integracao (sem rede)
- `npm run test:e2e` — extensao real no Chromium do Playwright em sites publicos (requer `npm run build:extension` e `npm run dev`)
  - `E2E_SITES=pinterest,x` repete sites especificos; `E2E_ONLY=upload HEADED=1` testa so a busca reversa por upload com janela

## Benchmarks (criterios de aceitacao do SPEC)

Requerem `npm run dev` rodando (exceto `bench:zip`). Resultados em `audit/evidence/`.

| Comando | Criterio | O que mede |
|---|---|---|
| `npm run bench:zip` | CA-01 | ZIP de 300 imagens reais (STORE x DEFLATE, Node e Chromium) |
| `npm run bench:hls` | CA-02 | HLS → MP4: duracao, reproducao, seek, audio e desfasagem A/V |
| `npm run bench:svg` / `npm run bench:svg-integrity` | CA-03 | SVGs reais: validade XML, viewBox, reducao e integridade visual (raster) |
| `npm run bench:phash` | CA-05 | pHash DCT em ~1000 imagens reais com transformacoes |

Relatorios de auditoria: `audit/reports/13` a `15`.
