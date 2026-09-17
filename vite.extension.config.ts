import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  root: path.resolve(__dirname, 'src/extension'),
  base: './',
  worker: {
    // visionWorker.ts é instanciado com { type: 'module' } e usa import() dinâmico (polyfill do
    // `chrome` antes de carregar @huggingface/transformers); o formato padrão do Vite para workers
    // (iife) não suporta múltiplos chunks/import dinâmico, então precisa ser 'es' explicitamente.
    format: 'es',
  },
  build: {
    outDir: path.resolve(__dirname, 'extension'),
    emptyOutDir: false,
    rollupOptions: {
      input: {
        dock: path.resolve(__dirname, 'src/extension/dock.html'),
      },
      output: {
        // Entrada fixa (dock.html referencia assets/dock.js).
        entryFileNames: 'assets/[name].js',
        // Chunks de code-splitting (modais, hls.js, jszip...). Prefixo "chunk-" garante
        // que nenhum arquivo comece com "_" (Chrome recusa carregar a extensao nesse caso).
        // Sem [hash]: extension/assets e versionado no git e o build nao limpa a pasta
        // (emptyOutDir: false), entao nomes estaveis evitam acumular arquivos orfaos.
        chunkFileNames: 'assets/chunk-[name].js',
        assetFileNames: 'assets/[name].[ext]',
        // Remove caracteres que o Chrome/sistema de arquivos rejeitam e "_"/"." iniciais.
        sanitizeFileName: (name: string) =>
          name
            .replace(/\0/g, '')
            .replace(/[^A-Za-z0-9._-]/g, '-')
            .replace(/^[_.]+/, ''),
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
