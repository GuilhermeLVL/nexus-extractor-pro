import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { 
  EXTENSION_MANIFEST, 
  EXTENSION_BACKGROUND_JS, 
  EXTENSION_CONTENT_JS, 
  EXTENSION_POPUP_HTML, 
  EXTENSION_POPUP_JS, 
  EXTENSION_STYLES_CSS 
} from '../src/data/extensionCode.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const extensionDir = path.join(rootDir, 'extension');
const iconsDir = path.join(extensionDir, 'icons');

// 1. Ensure target directories exist
if (!fs.existsSync(extensionDir)) {
  fs.mkdirSync(extensionDir, { recursive: true });
}
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

import { execSync } from 'child_process';

// 2. Build the React extension dock using Vite
try {
  console.log('📦 Compilando React Dock da Extensão via Vite...');
  execSync('npx vite build --config vite.extension.config.ts', { cwd: rootDir, stdio: 'inherit' });
} catch (err) {
  console.error('Erro ao compilar extensão via Vite:', err);
}

// Write popup files
fs.writeFileSync(path.join(extensionDir, 'popup.html'), EXTENSION_POPUP_HTML, 'utf-8');
fs.writeFileSync(path.join(extensionDir, 'popup.js'), EXTENSION_POPUP_JS, 'utf-8');
fs.writeFileSync(path.join(extensionDir, 'styles.css'), EXTENSION_STYLES_CSS, 'utf-8');

// Copy JSZip bundle
const jszipSource = path.join(rootDir, 'node_modules', 'jszip', 'dist', 'jszip.min.js');
if (fs.existsSync(jszipSource)) {
  fs.copyFileSync(jszipSource, path.join(extensionDir, 'jszip.min.js'));
}

// 3. Write icons (SVG and valid PNG fallback)
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00d2ff"/>
      <stop offset="100%" stop-color="#0077ff"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="#0f121a"/>
  <circle cx="64" cy="64" r="46" fill="url(#g)" opacity="0.2"/>
  <path d="M40 48L64 34L88 48V80L64 94L40 80Z" fill="url(#g)"/>
  <circle cx="64" cy="64" r="12" fill="#ffffff"/>
</svg>`;

fs.writeFileSync(path.join(iconsDir, 'icon16.svg'), iconSvg, 'utf-8');
fs.writeFileSync(path.join(iconsDir, 'icon48.svg'), iconSvg, 'utf-8');
fs.writeFileSync(path.join(iconsDir, 'icon128.svg'), iconSvg, 'utf-8');

// 1x1 valid blue-tinted PNG data buffer for standard Chrome manifest icons
const validPngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const pngBuffer = Buffer.from(validPngBase64, 'base64');
fs.writeFileSync(path.join(iconsDir, 'icon16.png'), pngBuffer);
fs.writeFileSync(path.join(iconsDir, 'icon48.png'), pngBuffer);
fs.writeFileSync(path.join(iconsDir, 'icon128.png'), pngBuffer);

// 4. Write README.md with direct installation guide
const readmeContent = `# Nexus Extractor Pro — Extensão Chrome Manifest V3 (Unpacked)
Versão: 7.0.0
Status: Pronta para Carregamento Local

## 🚀 Como Carregar Esta Extensão no Chrome / Edge / Brave em 30 Segundos:

1. Abra seu navegador baseado em Chromium (Google Chrome, Brave, Microsoft Edge ou Opera).
2. Na barra de endereços, digite:
   \`chrome://extensions\` (ou \`edge://extensions\` no Edge) e pressione Enter.
3. No canto superior direito, ATIVE a opção: **"Modo do desenvolvedor"** (Developer mode).
4. No canto superior esquerdo, clique no botão: **"Carregar sem compactação"** (Load unpacked).
5. Selecione EXATAMENTE esta pasta:
   \`${extensionDir}\`
6. Pronto! O ícone do **Nexus Extractor Pro** aparecerá na barra de ferramentas de extensões do seu navegador.

---

## 🎯 Como Usar nos Sites Reais:
- **Abrir a Dock Flutuante:** Clique no ícone da extensão ou pressione o atalho **Alt + X** em qualquer página da web (Instagram, Pinterest, ArtStation, e-commerces, etc.).
- **Modo Sniper (Quick-Capture):** Passe o mouse sobre qualquer imagem ou vídeo segurando **Alt** para ver o mini-painel de download rápido em 4K.
- **Deep Miner de Comentários & Feeds:** Ative a mineração contínua para rolar automaticamente a página e capturar centenas de mídias e metadados.
- **Download em Lote:** Selecione tudo e baixe em um único arquivo .ZIP compacto gerado na memória.
`;

fs.writeFileSync(path.join(extensionDir, 'README.md'), readmeContent, 'utf-8');

console.log('✅ Extensão Chrome Manifest V3 sincronizada com sucesso em: ' + extensionDir);
