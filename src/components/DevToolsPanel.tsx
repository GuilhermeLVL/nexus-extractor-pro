import React, { useState, useEffect } from 'react';
import {
  X, Code, Copy, Check, Terminal, FileCode, Hash, Database
} from 'lucide-react';
import { MediaItem } from '../types';
import { fileExtension } from '../utils/mediaSearch';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

interface DevToolsPanelProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
}

export const DevToolsPanel: React.FC<DevToolsPanelProps> = ({ item, isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'snippets' | 'datauri' | 'inspector' | 'fetchers'>('snippets');
  const [dataUri, setDataUri] = useState<string>('');
  const [dataUriLoading, setDataUriLoading] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  // Dimensoes medidas na imagem carregada quando o item nao traz largura/altura
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);

  // Sem dimensoes conhecidas nao ha proporcao: antes '1.78' e '16:9' eram inventados
  const width = item.width || measured?.width || 0;
  const height = item.height || measured?.height || 0;
  const hasDims = width > 0 && height > 0;
  const aspectRatio = hasDims ? (width / height).toFixed(2) : '';
  const simplifiedAspect = hasDims ? `${Math.round(width / gcd(width, height))}:${Math.round(height / gcd(width, height))}` : '';
  const ext = fileExtension(item) || (item.type === 'video' ? 'mp4' : '');
  const mime = item.mimeType || MIME_BY_EXT[ext] || '';
  const fileName = `asset_${item.id}${ext ? `.${ext}` : ''}`;

  function gcd(a: number, b: number): number {
    return b === 0 ? a : gcd(b, a % b);
  }

  // Generate Base64 Data URI via offscreen canvas or blob
  useEffect(() => {
    if (!isOpen || !item) return;

    if (item.src.startsWith('data:')) {
      setDataUri(item.src);
      return;
    }

    if (item.type === 'img') {
      setDataUriLoading(true);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = item.src;
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) setMeasured({ width: img.naturalWidth, height: img.naturalHeight });
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.min(img.naturalWidth || 800, 1920);
          canvas.height = Math.round(canvas.width * ((img.naturalHeight || 600) / (img.naturalWidth || 800)));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const uri = canvas.toDataURL('image/png');
            setDataUri(uri);
          }
        } catch {
          setDataUri(item.src);
        } finally {
          setDataUriLoading(false);
        }
      };
      img.onerror = () => {
        setDataUri(item.src);
        setDataUriLoading(false);
      };
    } else {
      setDataUri(item.src);
    }
  }, [isOpen, item]);

  // Escape key listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Code Snippets
  // Atributos so com dados reais: sem dimensoes/proporcao inventadas e type pelo formato real
  const pictureSnippet = [
    '<picture>',
    `  <source srcset="${item.src}"${mime ? ` type="${mime}"` : ''} />`,
    '  <img',
    `    src="${item.src}"`,
    `    alt="${item.alt || item.title || ''}"`,
    ...(hasDims ? [`    width="${width}"`, `    height="${height}"`] : []),
    '    loading="lazy"',
    '    decoding="async"',
    '  />',
    '</picture>',
  ].join('\n');

  const cssBackgroundSnippet = [
    '.media-container {',
    `  background-image: url("${item.src}");`,
    '  background-size: cover;',
    '  background-position: center;',
    '  background-repeat: no-repeat;',
    ...(hasDims ? [`  aspect-ratio: ${width} / ${height};`] : []),
    '}',
  ].join('\n');

  const tailwindSnippet = `className="w-full h-auto object-cover${hasDims ? ` aspect-[${width}/${height}]` : ''}"`;

  const jsFetchSnippet = `// Baixar a mídia com fetch
async function downloadAsset() {
  const res = await fetch("${item.src}");
  const blob = await res.blob();
  const fileUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = fileUrl;
  a.download = "${fileName}";
  a.click();
  URL.revokeObjectURL(fileUrl);
}`;

  const fetchDataUriSnippet = `// Converter a mídia em data URI (base64)
async function toDataUri(url = "${item.src}") {
  const res = await fetch(url);
  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}`;

  const axiosSnippet = `import axios from 'axios';

const { data } = await axios.get("${item.src}", {
  responseType: 'arraybuffer'
});`;

  const pythonSnippet = `import requests

url = "${item.src}"
res = requests.get(url, timeout=30)
res.raise_for_status()
with open("${fileName}", "wb") as f:
    f.write(res.content)`;

  const curlSnippet = `curl -L -f -s -o "${fileName}" "${item.src}"`;

  return (
    <div 
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-yellow-500/15 border border-yellow-500/30 flex items-center justify-center text-yellow-400">
              <Code className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Código da mídia</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-yellow-400">
                  Item #{item.id}
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">Código pronto para usar esta mídia em sites e scripts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            title="Fechar"
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-4 py-2 bg-neutral-950/60 border-b border-neutral-800 text-xs font-semibold overflow-x-auto">
          {[
            { id: 'snippets', label: 'HTML e CSS', icon: FileCode },
            { id: 'datauri', label: 'Base64', icon: Hash },
            { id: 'fetchers', label: 'Scripts para baixar', icon: Terminal },
            { id: 'inspector', label: 'Informações do arquivo', icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 shadow-sm'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {/* TAB 1: SNIPPETS HTML & CSS */}
          {activeTab === 'snippets' && (
            <div className="space-y-4">
              {/* Picture Tag */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">HTML &lt;picture&gt; responsivo</span>
                  <button
                    onClick={() => copyToClipboard(pictureSnippet, 'picture')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'picture' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'picture' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-yellow-300/90 overflow-x-auto leading-relaxed">
                  {pictureSnippet}
                </pre>
              </div>

              {/* CSS Background */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">CSS background-image</span>
                  <button
                    onClick={() => copyToClipboard(cssBackgroundSnippet, 'css')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'css' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'css' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-zinc-200/90 overflow-x-auto leading-relaxed">
                  {cssBackgroundSnippet}
                </pre>
              </div>

              {/* Tailwind Classes */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">Classes Tailwind</span>
                  <button
                    onClick={() => copyToClipboard(tailwindSnippet, 'tailwind')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'tailwind' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'tailwind' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-emerald-300/90 overflow-x-auto leading-relaxed">
                  {tailwindSnippet}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: DATA URI BASE64 */}
          {activeTab === 'datauri' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-white text-xs">Mídia em base64 (data URI)</h4>
                  <p className="text-[11px] text-neutral-400">
                    {dataUri.length > 0
                      ? `${(dataUri.length / 1024).toFixed(1)} KB • ${dataUri.length.toLocaleString()} caracteres`
                      : item.type === 'video' ? 'Carregando vídeo...' : 'Carregando imagem...'}
                  </p>
                </div>
                <button
                  onClick={() => copyToClipboard(dataUri, 'datauri')}
                  disabled={dataUriLoading || !dataUri}
                  className="px-3 py-1.5 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {copiedKey === 'datauri' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar base64</span>
                    </>
                  )}
                </button>
              </div>

              <div className="relative bg-neutral-950 rounded-xl border border-neutral-800 p-3 max-h-48 overflow-y-auto">
                <p className="font-mono text-[10px] text-neutral-400 break-all leading-relaxed">
                  {dataUri || 'Convertendo...'}
                </p>
              </div>

              <p className="text-[11px] text-neutral-500 leading-relaxed">
                <strong className="text-neutral-300">Dica:</strong> Cole este texto no atributo <code className="text-yellow-400">src=""</code> de uma tag &lt;img&gt; ou em arquivos SVG para incluir a mídia direto no código, sem depender de links externos.
              </p>
            </div>
          )}

          {/* TAB 3: CODE FETCHERS */}
          {activeTab === 'fetchers' && (
            <div className="space-y-4">
              {/* Fetch API */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">JavaScript (fetch)</span>
                  <button
                    onClick={() => copyToClipboard(jsFetchSnippet, 'js_fetch')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'js_fetch' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'js_fetch' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-zinc-200/90 overflow-x-auto leading-relaxed">
                  {jsFetchSnippet}
                </pre>
              </div>

              {/* Fetch -> data URI */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">JavaScript: converter em data URI</span>
                  <button
                    onClick={() => copyToClipboard(fetchDataUriSnippet, 'fetch_datauri')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                    aria-label="Copiar código: converter em data URI"
                    title="Copiar código: converter em data URI"
                  >
                    {copiedKey === 'fetch_datauri' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'fetch_datauri' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-zinc-200/90 overflow-x-auto leading-relaxed" data-testid="snippet-fetch-datauri">
                  {fetchDataUriSnippet}
                </pre>
              </div>

              {/* Axios */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">Axios (Node ou navegador)</span>
                  <button
                    onClick={() => copyToClipboard(axiosSnippet, 'axios')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'axios' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'axios' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-zinc-200/90 overflow-x-auto leading-relaxed">
                  {axiosSnippet}
                </pre>
              </div>

              {/* Python Requests */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">Python (requests)</span>
                  <button
                    onClick={() => copyToClipboard(pythonSnippet, 'python')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'python' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'python' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-yellow-300/90 overflow-x-auto leading-relaxed">
                  {pythonSnippet}
                </pre>
              </div>

              {/* cURL CLI */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">cURL (terminal)</span>
                  <button
                    onClick={() => copyToClipboard(curlSnippet, 'curl')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'curl' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'curl' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-emerald-300/90 overflow-x-auto leading-relaxed">
                  {curlSnippet}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: INSPECTOR TÉCNICO */}
          {activeTab === 'inspector' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">Resolução original</span>
                  <p className="text-sm font-bold font-mono text-white mt-0.5">
                    {hasDims ? `${width} × ${height}px${!item.width && measured ? ' (medida)' : ''}` : 'Desconhecida'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">Proporção</span>
                  <p className="text-sm font-bold font-mono text-zinc-300 mt-0.5">
                    {hasDims ? `${simplifiedAspect} (${aspectRatio}:1)` : 'Desconhecida'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">Formato</span>
                  <p className="text-sm font-bold font-mono text-zinc-300 mt-0.5">{mime || 'Desconhecido'}</p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">Tipo de mídia</span>
                  <p className="text-sm font-bold font-mono text-yellow-400 mt-0.5">
                    {({ img: 'Imagem', gif: 'GIF', video: 'Vídeo', svg: 'SVG', audio: 'Áudio' } as Record<string, string>)[item.type] || item.type}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">Tag de origem na página</span>
                  <p className="text-sm font-bold font-mono text-white mt-0.5">
                    &lt;{item.originTag || item.type}&gt;
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">Protocolo</span>
                  <p className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                    {item.src.startsWith('https:') ? 'HTTPS (seguro)' : item.src.startsWith('data:') ? 'Embutido (base64)' : 'HTTP'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 font-mono">ID do elemento</span>
                  <p className="text-xs font-bold font-mono text-neutral-300 truncate mt-0.5" title={item.elementId}>
                    {item.elementId || 'Sem elemento na página'}
                  </p>
                </div>
              </div>

              {/* Canonical URL Box */}
              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-neutral-200">Link da mídia</span>
                  <button
                    onClick={() => copyToClipboard(item.src, 'canonical_url')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'canonical_url' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'canonical_url' ? 'Copiado!' : 'Copiar link'}</span>
                  </button>
                </div>
                <p className="p-2 rounded bg-neutral-900 font-mono text-[10px] text-neutral-300 break-all border border-neutral-800">
                  {item.src}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
          <span className="text-[11px]">Código gerado a partir do link da mídia</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-semibold transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
