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
- `npm test` — testes unitarios e de integracao
