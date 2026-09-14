import React, { useState, useEffect } from 'react';
import { 
  X, Code, Copy, Check, Terminal, FileCode, Layers, 
  ExternalLink, Hash, Database, RefreshCw, Cpu
} from 'lucide-react';
import { MediaItem } from '../types';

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

  const aspectRatio = item.width && item.height ? (item.width / item.height).toFixed(2) : '1.78';
  const simplifiedAspect = item.width && item.height
    ? `${Math.round(item.width / gcd(item.width, item.height))}:${Math.round(item.height / gcd(item.width, item.height))}`
    : '16:9';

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
  const pictureSnippet = `<picture>
  <source srcset="${item.src}" type="image/webp" />
  <img 
    src="${item.src}" 
    alt="${item.alt || item.title || 'Asset'}" 
    width="${item.width || 800}" 
    height="${item.height || 600}" 
    loading="lazy" 
    decoding="async" 
    class="w-full h-auto object-cover"
  />
</picture>`;

  const cssBackgroundSnippet = `.media-container {
  background-image: url("${item.src}");
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  aspect-ratio: ${simplifiedAspect};
}`;

  const tailwindSnippet = `className="w-full h-auto object-cover aspect-[${simplifiedAspect}] rounded-xl shadow-lg"`;

  const jsFetchSnippet = `// Baixar ativo via Fetch API
async function downloadAsset() {
  const res = await fetch("${item.src}");
  const blob = await res.blob();
  const fileUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = fileUrl;
  a.download = "asset_${item.id}.${item.type === 'video' ? 'mp4' : 'jpg'}";
  a.click();
}`;

  const axiosSnippet = `import axios from 'axios';

const { data } = await axios.get("${item.src}", {
  responseType: 'arraybuffer'
});`;

  const pythonSnippet = `import requests

url = "${item.src}"
headers = {"User-Agent": "NexusExtractor/7.5"}
res = requests.get(url, headers=headers)
with open("asset_${item.id}.${item.type === 'video' ? 'mp4' : 'jpg'}", "wb") as f:
    f.write(res.content)`;

  const curlSnippet = `curl -L -s -o "asset_${item.id}.${item.type === 'video' ? 'mp4' : 'jpg'}" "${item.src}"`;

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
                <span>Dev Inspector & Code Generator</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-yellow-400">
                  Item #{item.id}
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">Snippets prontos, Data URI e especificações técnicas para engenharia web</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-4 py-2 bg-neutral-950/60 border-b border-neutral-800 text-xs font-semibold overflow-x-auto">
          {[
            { id: 'snippets', label: 'HTML & CSS', icon: FileCode },
            { id: 'datauri', label: 'Base64 Data URI', icon: Hash },
            { id: 'fetchers', label: 'Fetch / Axios / cURL', icon: Terminal },
            { id: 'inspector', label: 'Metadados & Headers', icon: Cpu },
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
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">HTML &lt;picture&gt; Responsive</span>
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
                <pre className="p-3 font-mono text-[11px] text-cyan-300/90 overflow-x-auto leading-relaxed">
                  {cssBackgroundSnippet}
                </pre>
              </div>

              {/* Tailwind Classes */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">Tailwind CSS Utility Classes</span>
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
                  <h4 className="font-bold text-white text-xs">String Data URI (Base64)</h4>
                  <p className="text-[11px] text-neutral-400">
                    {dataUri.length > 0
                      ? `${(dataUri.length / 1024).toFixed(1)} KB • ${dataUri.length.toLocaleString()} caracteres`
                      : 'Carregando stream...'}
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
                      <span>Copiado com Sucesso!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Base64 Data URI</span>
                    </>
                  )}
                </button>
              </div>

              <div className="relative bg-neutral-950 rounded-xl border border-neutral-800 p-3 max-h-48 overflow-y-auto">
                <p className="font-mono text-[10px] text-neutral-400 break-all leading-relaxed">
                  {dataUri || 'Processando conversão via canvas offscreen...'}
                </p>
              </div>

              <p className="text-[11px] text-neutral-500 leading-relaxed">
                <strong className="text-neutral-300">Dica:</strong> Cole esta string no atributo <code className="text-yellow-400">src=""</code> de tags &lt;img&gt; ou em arquivos SVG para incorporar a mídia diretamente no código sem depender de URLs externas.
              </p>
            </div>
          )}

          {/* TAB 3: CODE FETCHERS */}
          {activeTab === 'fetchers' && (
            <div className="space-y-4">
              {/* Fetch API */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">JavaScript Fetch API</span>
                  <button
                    onClick={() => copyToClipboard(jsFetchSnippet, 'js_fetch')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'js_fetch' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'js_fetch' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-blue-300/90 overflow-x-auto leading-relaxed">
                  {jsFetchSnippet}
                </pre>
              </div>

              {/* Axios */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">Axios (Node / Web)</span>
                  <button
                    onClick={() => copyToClipboard(axiosSnippet, 'axios')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'axios' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'axios' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3 font-mono text-[11px] text-cyan-300/90 overflow-x-auto leading-relaxed">
                  {axiosSnippet}
                </pre>
              </div>

              {/* Python Requests */}
              <div className="bg-neutral-950 rounded-xl border border-neutral-800 overflow-hidden">
                <div className="px-3 py-2 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">Python Requests</span>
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
                  <span className="font-mono text-[11px] text-neutral-300 font-semibold">cURL Terminal Command</span>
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
                  <span className="text-[10px] text-neutral-500 uppercase font-mono">Resolução Nativa</span>
                  <p className="text-sm font-bold font-mono text-white mt-0.5">
                    {item.width && item.height ? `${item.width} × ${item.height}px` : 'Dinâmica'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-mono">Aspect Ratio</span>
                  <p className="text-sm font-bold font-mono text-cyan-400 mt-0.5">
                    {simplifiedAspect} ({aspectRatio}:1)
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-mono">Tipo de Mídia</span>
                  <p className="text-sm font-bold uppercase font-mono text-yellow-400 mt-0.5">
                    {item.type}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-mono">Tag DOM de Origem</span>
                  <p className="text-sm font-bold font-mono text-white mt-0.5">
                    &lt;{item.originTag || item.type}&gt;
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-mono">Protocolo</span>
                  <p className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                    {item.src.startsWith('https:') ? 'HTTPS (TLS)' : item.src.startsWith('data:') ? 'Inline Base64' : 'HTTP'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-mono">DOM Element ID</span>
                  <p className="text-xs font-bold font-mono text-neutral-300 truncate mt-0.5" title={item.elementId}>
                    {item.elementId || 'virtual-node'}
                  </p>
                </div>
              </div>

              {/* Canonical URL Box */}
              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-neutral-200">URL Canônica / Endpoint do Asset</span>
                  <button
                    onClick={() => copyToClipboard(item.src, 'canonical_url')}
                    className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] flex items-center gap-1 transition-colors"
                  >
                    {copiedKey === 'canonical_url' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'canonical_url' ? 'Copiado!' : 'Copiar URL'}</span>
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
          <span className="text-[11px]">Nexus Developer Toolkit • v7.5</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-semibold transition-colors"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
};
