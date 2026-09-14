# Nexus Extractor Pro — Extensão Chrome (Manifest V3, unpacked)

Esta pasta é a fonte da verdade da extensão. O pacote .ZIP baixado pelo site é montado a partir dela.

## Como gerar

Na raiz do projeto:

```bash
npm run build:extension
```

Isso compila o dock React (`src/extension` -> `extension/dock.html` + `extension/assets/`) e depois executa `scripts/sync-extension.ts`, que copia `jszip.min.js` e gera os ícones PNG (16/48/128).

## Como carregar no Chrome / Edge / Brave

1. Abra `chrome://extensions` (ou `edge://extensions`).
2. Ative o "Modo do desenvolvedor".
3. Clique em "Carregar sem compactação" e selecione esta pasta (ou a pasta descompactada do .ZIP).

## Atalhos

- **Alt + X**: abre/fecha o painel na página (tratado pelo content script).
- **Alt + S**: Nexus Lens (comando do manifest; pode ser alterado em `chrome://extensions/shortcuts`).
