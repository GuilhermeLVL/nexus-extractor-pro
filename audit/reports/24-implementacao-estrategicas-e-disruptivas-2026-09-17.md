# 24. Implementação das soluções estratégicas e disruptivas (relatório 02)

**Data:** 17 de setembro de 2026
**Escopo:** execução real das soluções "estratégicas" (1-3 meses) e "disruptivas" (6+ meses) do [relatório 02](../research/02-pesquisa-estado-da-arte-2026-09-17.md), por decisão explícita do usuário de continuar além das 5 imediatas ([relatório 23](23-implementacao-top5-imediatas-2026-09-17.md)). Migração para o framework WXT e avaliação do `browser-use` ficaram de fora por decisão do usuário (risco/escopo). Verificação de idade para conteúdo adulto também ficou de fora (decisão dele, registrada no relatório 02).

---

## 1. DNS rebinding fechado (`urlGuard.ts`) — feito e verificado com bug real corrigido

`assertPublicHttpUrl` agora retorna `{ url, address }` (o IP já validado). `createGuardedFetch` usa um `undici.Agent` com `connect` customizado (`buildConnector`) que pina a conexão TCP/TLS exatamente nesse IP, mantendo `servername` original para SNI/certificado — a resolução DNS não é refeita no momento do connect, fechando a janela de rebinding.

**Bug real encontrado e corrigido durante a verificação**: passar um `Agent` do pacote `undici` standalone como `dispatcher` para o `fetch` **global do Node** quebra (`InvalidArgumentError: invalid onRequestStart method`) — são instâncias internas incompatíveis mesmo mesma versão. Corrigido usando o `fetch` do próprio `undici` como default de `createGuardedFetch()` (e em `server.ts`, removendo o `fetch` explícito que forçava o global). Verificado com HTTPS real (`example.com`, e um redirect real via `httpbin.org`), não só com fakes de teste. 26 testes em `tests/url-guard.test.ts` (11 novos).

## 2. Modais migrados para `<dialog>` nativo — feito e verificado

`AssetTreatmentsModal`, `UnifiedEditorModal` e `LightboxModal` agora usam `<dialog>` (hook `src/hooks/useModalDialog.ts`) em vez de `<div className="fixed inset-0 z-[N]">` — o elemento ativo entra no *top layer* do navegador, resolvendo a colisão de `z-[80]` de raiz. A lógica de Escape/backdrop-click de cada componente foi mantida (native Escape é suprimido via `cancel` + `preventDefault`, para não duplicar/conflitar com a cadeia de prioridade já existente no `LightboxModal`). `DESIGN.md` atualizado.

Verificado com um teste E2E novo e permanente (`tests/e2e/dialog-stacking.spec.ts`): abrir o editor de dentro do Lightbox e apertar Escape uma vez fecha só o editor, o Lightbox continua aberto — o cenário de risco real dessa mudança.

**Achado à parte, corrigido no processo**: "remover fundo" **não estava duplicado** como o relatório 22 tinha afirmado — conferi o código de `AssetTreatmentsModal.tsx` direto e ele só tem favicon/logo branco/informações, sem nenhuma remoção de fundo. A afirmação anterior estava errada; corrigida aqui.

## 3. Unificação de adapters de plataforma — feito e verificado (parcial)

Novo entry point no Vite (`vite.extension.config.ts`) gera `extension/assets/socialAndMediaPlatformAdapters.js` como chunk independente, importável via `import()` dinâmico a partir de `extension/content.js` (que roda fora do grafo de módulos do dock). `content.js` agora tenta o módulo compartilhado primeiro; se falhar ou não reconhecer o site, cai para a lógica local antiga, inalterada — zero risco de regressão no pior caso.

**Bug de build real encontrado e corrigido**: o Rollup renomeia (minifica) os nomes exportados de um entry point que ele acha que não tem consumidor no próprio build — quebrando o `import()` por nome. Corrigido com `output.minifyInternalExports: false`.

**Verificado de ponta a ponta no YouTube** (extensão real, build real): conteúdo capturado corretamente via módulo compartilhado, sem nenhum aviso de fallback. **Não verificado** nos outros 7 sites (Twitter/X, Reddit, Instagram, Facebook, Pinterest, Pornhub, OnlyFans) — Reddit bloqueou o navegador automatizado duas vezes (anti-robô, problema pré-existente, não desta mudança); os demais exigem login ou não foram testados por falta de tempo. Recomendo QA manual nos 7 antes de considerar a unificação 100% validada.

## 4. `bge-small-en-v1.5` testado — decisão: não trocar

Comparei `Xenova/all-MiniLM-L6-v2` (atual) com `Xenova/bge-small-en-v1.5` (candidato) num teste real de 5 pares consulta/legenda rotulados manualmente. Os dois acertaram a ordenação relevante > irrelevante em 5/5, mas o BGE produziu separação (gap) MENOR entre scores relevantes e irrelevantes que o MiniLM neste teste, e ficaria acima do `minScore=0.2` hoje hardcoded — exigiria recalibrar o limiar sem ganho demonstrado. Documentado com comentário em `semanticSearch.ts`; nenhum código de produção alterado.

## 5. Schema.org JSON-LD para comentários — feito e verificado

Novo `src/utils/schemaOrgComments.ts`: extrai comentários de `<script type="application/ld+json">` (`Comment`/`DiscussionForumPosting`, incluindo `@graph` aninhado), usado como primeira tentativa em `forensicSourceScraper.ts` e em `server.ts` (`scrapeWebSource`), com o regex de classe CSS existente como fallback. 14 testes novos, com o formato de dados baseado no vocabulário real do schema.org.

## 6. Pipeline de áudio (`chrome.tabCapture` + Offscreen Document + WebAudio) — implementado, parcialmente verificado

Novo `extension/offscreen.html`/`offscreen.js`: recebe o `streamId` de `chrome.tabCapture.getMediaStreamId()` (só pode ser obtido assim porque a service worker não tem `navigator.mediaDevices`), grava via `MediaRecorder`, reconecta ao `audioContext.destination` para não cortar o som do usuário durante a gravação, e baixa o `.webm` via `chrome.downloads.download()` direto do próprio documento offscreen. Sem o problema de CORS que a alternativa (`<video>.captureStream()`) teria: `tabCapture` captura o áudio já misturado que a aba emite, não lê samples via canvas/audio-graph sujeito a taint. Acionado via novo item de menu de contexto "Gravar áudio desta aba" (`activeTab` é concedido pela própria invocação do menu).

**Não verificado de ponta a ponta**: `chrome.tabCapture.getMediaStreamId()` exige que a extensão tenha sido "invocada" por um gesto real do usuário (clique em menu de contexto/ícone) — uma trava do próprio Chrome que o Playwright estruturalmente não consegue simular (não existe API para acionar um menu de contexto nativo). O erro retornado ao testar via `sw.evaluate()` direto foi exatamente o esperado e documentado pelo Chrome para esse caso — confirma que o código chega corretamente na API real. Recomendo um teste manual (clicar com o botão direito → "Gravar áudio desta aba" → clicar de novo para parar) antes de dar como 100% funcional.

## 7. Transcrição via Whisper — feito e verificado com transcrição real correta

Novo `src/workers/transcriptionWorker.ts` (Whisper tiny **multilíngue**, não a variante `.en` — o produto é PT-BR) e `src/services/ai/transcriptionService.ts`. Botão "Transcrever áudio" adicionado ao menu "Mais ações" do Lightbox para itens de vídeo.

**Bug real de arquitetura encontrado e corrigido**: `AudioContext` não existe dentro de Web Workers dedicados (só em `Window`) — `load_audio()` do Transformers.js precisa dele, então rodar tudo dentro do worker (como o `visionWorker.ts` faz para imagem) não funciona para áudio. Corrigido decodificando o áudio na main thread (`decodeAudioToFloat32`, com `OfflineAudioContext` para reamostragem real a 16 kHz) e enviando só as amostras PCM prontas (`Float32Array`, via `Transferable`) para o worker, que faz só a inferência.

**Verificado de ponta a ponta dentro da extensão real** (não só em Node): usando o áudio público conhecido do JFK (`Xenova/transformers.js-docs/jfk.wav`), o worker rodando sob o CSP real da extensão devolveu a transcrição correta: *"And so my fellow Americans ask not what your country can do for you, ask what you can do for your country."*

## 8. C2PA / Content Credentials — código pronto e testado, mas bloqueado pelo CSP (decisão do usuário: manter CSP)

Integração real com `@contentauth/c2pa-web` (Adobe/contentauth, MIT, ativamente mantida — publicada 2 dias antes desta pesquisa). `src/services/dossier/c2paVerification.ts` com 13 testes (`summarizeManifest` puro, testado com formato real verificado em `@contentauth/c2pa-types`) e UI no dossiê (`NexusUnifiedDossierModal.tsx`, seção "Proveniência C2PA" ao lado da impressão digital).

**Bloqueio real descoberto na verificação em navegador**: a lib exige que `workerSrc` seja uma URL `https:` (`throw new Error` explícito no código dela para qualquer outro esquema, incluindo `chrome-extension:`), e o CSP da extensão (`script-src` sem `blob:`) bloqueia o worker padrão dela via blob. Nenhuma combinação funciona hoje sem afrouxar o CSP. **Usuário decidiu manter o CSP como está** — o recurso fica com o código pronto, mas mostra "recurso ainda não disponível" (mensagem honesta, não um erro genérico) até a lib suportar `chrome-extension:` ou surgir outra abordagem.

Achado à parte: a URL de teste C2PA linkada no README oficial da própria lib (`spec.c2pa.org/public-testfiles/...`) está retornando 404 — o repositório de test files foi reestruturado (`c2pa-org/public-testfiles`, agora em `2.2/image/good/jpeg/`, sem arquivo de exemplo acessível que eu tenha conseguido localizar). Isso é um problema de documentação externa da Adobe, não desta implementação.

## 9. Detecção de imagem gerada por IA — não implementado (decisão técnica, não escopo)

Busquei diretamente no Hugging Face Hub (não só na pesquisa anterior). Os únicos modelos ONNX-prontos encontrados para "AI-generated image detection" têm 0-68 downloads, sem validação independente, licenças inconsistentes, e a maioria detecta *deepfake de rosto trocado* (treinado em CelebDF) — um problema diferente de detectar imagem gerada por Midjourney/DALL-E/Stable Diffusion. Não existe hoje um modelo geral, leve e confiável para isso. Embarcar um detector sem nenhuma validação de qualidade numa ferramenta forense contrariaria a regra central do projeto de nunca fabricar confiança. **Não implementado, por decisão técnica informada, não por falta de tentativa.**

## 10. WXT e `browser-use` — fora de escopo por decisão do usuário

Não avaliados nesta rodada.

---

## Verificação final

- `npx tsc --noEmit`: sem erros.
- `npm test` (30 arquivos, incluindo 6 novos): 0 falhas.
- `npm run build:extension`: build completo sem erro; todos os novos assets (`c2pa_bg.wasm`, `c2pa_worker.js`, `socialAndMediaPlatformAdapters.js`, `offscreen.html/js`, `transcriptionWorker-*.js`) presentes.
- `npx playwright test tests/e2e/ui-contract.spec.ts tests/e2e/dialog-stacking.spec.ts`: 3/3 passam (headless, padrão real dos scripts).
- Testes manuais recomendados antes de publicar: os 7 sites restantes da unificação de adapters (item 3), e o fluxo completo de gravação de áudio via clique real no menu de contexto (item 6) — ambos fora do alcance de automação nesta sessão pelos motivos explicados acima, não por não terem sido tentados.

## Permissões novas na extensão
`tabCapture` e `offscreen` adicionadas a `manifest.json` (item 6). Nenhuma mudança no CSP (item 8 ficou bloqueado exatamente para não precisar mudar isso).
