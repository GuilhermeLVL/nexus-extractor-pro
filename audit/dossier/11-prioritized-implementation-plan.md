# Plano de Implementacao Priorizado em Etapas

## Etapa 1 — Fundacao do Dominio e Provedor de IA
1. Criar `src/types/dossier.ts` com as interfaces formais de `Dossier`, `Source`, `Evidence`, `Claim`, `Entity`, `Summary`, `Analysis` e status de verificacao.
2. Implementar `src/services/ai/BrowserAIProvider.ts` com:
   - Interface `BrowserAIProvider`.
   - `ChromeBuiltInAIProvider` (Prompt API, Summarizer, Translator, LanguageDetector com eventos de disponibilidade e download).
   - `EdgeBuiltInAIProvider`.
   - `RemoteFallbackProvider`.
   - `UnavailableProvider`.

## Etapa 2 — Motor de Captura e Higienizacao de Pagina
1. Desenvolver `src/services/capture/pageContentExtractor.ts`:
   - Algoritmo de extracao de conteudo principal (`main`, `article`, densidade de texto).
   - Captura de selecao ativa do usuario (`window.getSelection()`).
   - Normalizacao de metadados (titulo, autor, data, dominio, idioma).
   - Segmentacao de texto em blocos de tamanho seguro para o modelo on-device.

## Etapa 3 — Interface do Painel Lateral (Side Panel)
1. Criar componente `src/components/dossier/DossierSidePanel.tsx`:
   - Abas: Capturar, Entender, Extrair, Investigar, Dossie, Ajustes.
   - Design monocromatico rigoroso, sem emojis, tipografia de alta legibilidade.
   - Botoes de acao rapida: "Capturar Pagina", "Capturar Selecao".
   - Cards de evidencia com expansao progressiva (progressive disclosure).

## Etapa 4 — Integracao na Extensao e Service Worker
1. Atualizar `extension/background.js` para suportar comandos de abertura direta do `sidePanel`.
2. Atualizar `extension/content.js` para responder a mensagens de extracao de texto limpo e envio de selecao.
3. Configurar ponto de entrada no `ExtensionDockApp.tsx` para chavear entre o modo Extrator de Midias e o modo Investigador de Dossie no painel lateral.

## Etapa 5 — Suite de Testes e Validacao
1. Escrever testes unitarios em `tests/dossier-pipeline.test.ts` cobrindo o extrator de conteudo, modelo de dados, provimento de IA e geracao de claims.
2. Validar tipagem com `npx tsc --noEmit` e compilar bundle da extensao com `npm run build:extension`.
