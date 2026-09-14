# Matriz de Capacidades do Navegador e IA Integrada

## 1. Definicao Formal de Capacidades

Para operar com seguranca e sem falhas silenciosas, a aplicacao deve inspecionar em tempo de execucao a presenca e prontidao de cada subsistema:

```ts
export type AIAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unsupported"
  | "error";

export interface BrowserCapabilities {
  sidePanel: boolean;
  promptApi: boolean;
  summarizerApi: boolean;
  translatorApi: boolean;
  languageDetectorApi: boolean;
  writerApi: boolean;
  rewriterApi: boolean;
  proofreaderApi: boolean;
  multimodalPrompt: boolean;
  structuredOutput: boolean;
  fileSystemAccess: boolean;
  eyeDropper: boolean;
  speechRecognition: boolean;
}
```

## 2. Inventario de APIs no Ambiente de Execucao

| Capacidade | API Nativa | Estado no Chrome 128+ | Estado no Edge 148+ | Fallback do Sistema |
| :--- | :--- | :--- | :--- | :--- |
| **Painel Lateral** | `chrome.sidePanel` | Nativo estavel | Nativo estavel | Iframe flutuante em navegadores legados |
| **Prompt On-Device** | `window.ai.languageModel` | Experimental (flag/Gemini Nano) | Preview (Copilot/Nano) | Fallback remoto seguro com aviso explicito |
| **Resumo de Conteudo** | `window.ai.summarizer` | Origin Trial / Flag | Preview em canais dev | Prompt API com instrucao de resumo ou fallback remoto |
| **Traducao Local** | `window.ai.translator` | Origin Trial / Flag | Nativo Edge 148 | Traducao em lote remota ou aviso de indisponibilidade |
| **Deteccao de Idioma** | `window.ai.languageDetector` | Origin Trial / Flag | Nativo Edge 148 | Heuristica de stop-words local em JavaScript |
| **Redacao e Reescrerita**| `window.ai.writer` / `rewriter` | Origin Trial | Preview Edge 148 | Prompt API estruturada com template fixo |
| **Saida Estruturada JSON**| `window.ai.languageModel({ responseSchema })` | Chrome 130+ | Edge Canary/Dev | Parsing defensivo com regex e extrator de markdown |
| **Conta-gotas da Tela** | `window.EyeDropper` | Nativo estavel | Nativo estavel | Desativado com aviso claro de incompatibilidade |
| **Acesso ao Disco Local**| `window.showDirectoryPicker` | Nativo estavel | Nativo estavel | Download padrao via `chrome.downloads` / Blob |
| **Reconhecimento de Voz**| `webkitSpeechRecognition` | Nativo estavel | Nativo estavel | Entrada por teclado padrao |
