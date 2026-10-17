import React, { useState, useEffect } from 'react';
import { MediaItem, MediaLinkKind, WorkspaceProfile } from '../types';
import {
  X, Copy, Check, Sparkles, Download, Code, Layers,
  Search, Fingerprint, FileText, Palette, Globe,
  ExternalLink, PictureInPicture2, Cpu,
  MessageSquare, User, BookOpen, Quote, Pipette, FolderDown, Link as LinkIcon
} from 'lucide-react';
import { 
  pickScreenColor, 
  detectNativeCapabilities, 
  saveMediaBatchToLocalDirectory,
  NativeCapabilities
} from '../services/nativeBrowserApis';
import { loadImageBlob, sha256Hex } from '../utils/imageFingerprint';
import { optimizeSvg, SvgOptimizationResult } from '../utils/svgOptimizer';
import {
  convertComputedCssToTailwind,
  extractPaletteColors,
  generateOSINTDorks,
  getWaybackSaveUrl
} from '../utils/forensicsAndProcessing';
import { convertBlobToFormat, detectAlpha } from '../utils/imageConvert';
import { hexToHsl, paletteToAse, paletteToCssVariables } from '../utils/paletteExport';
import { postToHostPage } from '../extension/hostMessaging';
import { trackingParamsOf } from '../utils/linkDestination';
import { buildLoraCaption } from '../utils/loraCaption';
import { displayTitleOf } from '../utils/mediaTitle';

/** Rotulo do link pela origem: o usuario precisa saber POR QUE aquele link esta ali. */
const MEDIA_LINK_LABELS: Record<MediaLinkKind, string> = {
  self: 'Esta mídia leva a',
  post: 'Publicação original',
  profile: 'Perfil de quem publicou',
  card: 'Também nesta publicação',
};

/** "https://www.youtube.com/watch?v=abc" -> "youtube.com/watch". Deixa o destino obvio. */
function hostAndPathOf(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/$/, '');
    return path && path !== '/' ? `${host}${path}` : host;
  } catch {
    return url;
  }
}

interface UnifiedInspectorSheetProps {
  item: MediaItem | null;
  isOpen: boolean;
  onClose: () => void;
  workspace: 'user' | 'artist' | 'dev' | 'researcher';
  onWorkspaceChange: (ws: 'user' | 'artist' | 'dev' | 'researcher') => void;
  onDownload: (item: MediaItem) => void;
  onAnalyzeAI?: (item: MediaItem) => void;
  onTriggerPiP?: (elementId?: string) => void;
  onOpenKnowledgeModal?: (quoteText?: string) => void;
}

export const UnifiedInspectorSheet: React.FC<UnifiedInspectorSheetProps> = ({
  item,
  isOpen,
  onClose,
  workspace,
  onWorkspaceChange,
  onDownload,
  onAnalyzeAI,
  onTriggerPiP,
  onOpenKnowledgeModal,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAllMediaLinks, setShowAllMediaLinks] = useState(false);
  const [sha256, setSha256] = useState<string>('Calculando...');
  const [svgOpt, setSvgOpt] = useState<SvgOptimizationResult | null>(null);
  const [svgError, setSvgError] = useState<string | null>(null);
  const [tailwindClasses, setTailwindClasses] = useState<string>('');
  const [palette, setPalette] = useState<{ hex: string; hsl: string }[]>([]);
  const [isConvertingFormat, setIsConvertingFormat] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'metadata'>('profile');
  const [nativeCaps, setNativeCaps] = useState<NativeCapabilities>({
    hasEyeDropper: false,
    hasGeminiNano: false,
    hasNativeSpeechRecognition: false,
    hasFileSystemAccess: false,
    hasWebGpu: false,
  });
  const [pickedColors, setPickedColors] = useState<{ hex: string; hsl: string }[]>([]);
  // Transparencia verificada nos pixels e motivo quando os estilos computados nao estao disponiveis
  const [alphaInfo, setAlphaInfo] = useState<string>('');
  const [stylesError, setStylesError] = useState<string>('');
  const [isSavingDirect, setIsSavingDirect] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [saveStatusMessage, setSaveStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    detectNativeCapabilities().then(setNativeCaps);
  }, []);

  const handlePickColor = async () => {
    try {
      const hex = await pickScreenColor();
      if (hex) {
        // HSL calculado a partir do hex (antes o campo hsl recebia o proprio hex)
        const newColor = { hex, hsl: hexToHsl(hex) };
        setPickedColors(prev => [newColor, ...prev.filter(c => c.hex !== hex)].slice(0, 5));
        handleCopy(hex, 'eyedropper');
      }
    } catch (err) {
      console.warn('EyeDropper não disponível:', err);
    }
  };

  const handleSaveDirectToDisk = async () => {
    if (!item) return;
    setIsSavingDirect(true);
    setSaveStatusMessage(null);
    try {
      const resp = await fetch(item.src);
      const blob = await resp.blob();
      const ext = item.type === 'video' ? 'mp4' : item.type === 'svg' ? 'svg' : 'png';
      const safeTitle = (item.title || 'nexus_asset').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${safeTitle}.${ext}`;
      const res = await saveMediaBatchToLocalDirectory([{ filename, blob }]);
      if (res.success) {
        setSaveStatusMessage('Arquivo salvo na pasta escolhida.');
        setTimeout(() => setSaveStatusMessage(null), 3000);
      }
    } catch (err) {
      console.warn('Falha no salvamento direto:', err);
    } finally {
      setIsSavingDirect(false);
    }
  };

  useEffect(() => {
    if (!item) return;
    setShowAllMediaLinks(false);

    // 1. SHA-256 dos BYTES da midia (antes: hash da string da URL rotulado como custodia)
    if (item.type === 'video') {
      setSha256('Não calculada para vídeo (o arquivo pode ser muito grande)');
    } else {
      setSha256('Calculando...');
      loadImageBlob(item.src)
        .then(({ blob }) => blob.arrayBuffer())
        .then(sha256Hex)
        .then(setSha256)
        .catch((err) => setSha256(`Indisponível: ${err?.message || 'não foi possível ler o arquivo da mídia'}`));
    }

    // 2. Se for SVG, otimiza com SVGO real (antes: em falha, "otimizava" um quadrado ficticio)
    setSvgOpt(null);
    setSvgError(null);
    if (item.type === 'svg') {
      fetch(item.src)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        })
        .then((text) => optimizeSvg(text))
        .then(setSvgOpt)
        .catch((err) => setSvgError(`Não foi possível ler o SVG: ${err?.message || 'o site bloqueou o acesso ou houve falha de rede'}. Tente abrir a mídia em uma nova aba.`));
    }

    // 3. CSS para Tailwind v4: somente com estilos computados reais do elemento, pedidos ao content.js
    // (NEXUS_GET_COMPUTED_STYLES). Antes nada preenchia computedStyles e o recurso nunca funcionava.
    setTailwindClasses('');
    setStylesError('');
    let stylesTimer: ReturnType<typeof setTimeout> | undefined;
    let onStylesMessage: ((event: MessageEvent) => void) | undefined;
    if (item.computedStyles) {
      setTailwindClasses(convertComputedCssToTailwind(item.computedStyles));
    } else if (item.crossOriginFrame) {
      setStylesError('Indisponível: a mídia está dentro de um quadro de outro site.');
    } else if (!item.elementId || typeof window === 'undefined' || window.parent === window) {
      setStylesError('Indisponível: a mídia não está ligada a um elemento de uma página aberta.');
    } else {
      const requestId = `styles_${item.id}_${Date.now()}`;
      onStylesMessage = (event: MessageEvent) => {
        if (event.source !== window.parent) return;
        const data = event.data;
        if (!data || data.type !== 'NEXUS_COMPUTED_STYLES' || data.requestId !== requestId) return;
        if (stylesTimer) clearTimeout(stylesTimer);
        if (data.error) {
          setStylesError(`Indisponível: ${data.error}`);
        } else {
          const classes = convertComputedCssToTailwind(data.styles || {});
          if (classes) setTailwindClasses(classes);
          else setStylesError('Os estilos do elemento não têm classes Tailwind equivalentes.');
        }
      };
      window.addEventListener('message', onStylesMessage);
      postToHostPage({ type: 'NEXUS_GET_COMPUTED_STYLES', elementId: item.elementId, requestId });
      stylesTimer = setTimeout(() => setStylesError('Indisponível: a página não respondeu ao pedido de estilos. Recarregue a página e tente de novo.'), 2500);
    }

    // 4. Paleta Cromática
    if (item.type === 'img') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = item.src;
      img.onload = () => {
        setPalette(extractPaletteColors(img));
      };
    }

    // 5. Transparencia verificada nos pixels decodificados (o filtro do dock so olha o formato)
    setAlphaInfo('');
    if (item.type === 'img' || item.type === 'gif') {
      setAlphaInfo('Verificando...');
      loadImageBlob(item.src)
        .then(({ blob }) => detectAlpha(blob))
        .then((hasAlpha) => setAlphaInfo(hasAlpha ? 'Tem pixels transparentes' : 'Sem transparência'))
        .catch((err) => setAlphaInfo(`Indisponível: ${err?.message || 'não foi possível ler a imagem'}`));
    }

    return () => {
      if (stylesTimer) clearTimeout(stylesTimer);
      if (onStylesMessage) window.removeEventListener('message', onStylesMessage);
    };
  }, [item]);

  // Fechamento instantâneo via tecla Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || !item) return null;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleConvertDownload = async (targetFormat: 'image/png' | 'image/jpeg') => {
    setIsConvertingFormat(true);
    try {
      const ext = targetFormat === 'image/png' ? 'png' : 'jpg';
      // Bytes via fetch direto ou proxy, decodificados sem canvas "tainted" (antes <img crossOrigin> falhava sem CORS)
      const { blob } = await loadImageBlob(item.src);
      const converted = await convertBlobToFormat(blob, targetFormat);
      const url = URL.createObjectURL(converted);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${(item.title || 'nexus_asset').replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setConvertError(null);
    } catch (err: any) {
      // Antes baixava o original sem avisar; agora explica e so baixa o original com confirmacao
      setConvertError(
        `Não foi possível converter para ${targetFormat === 'image/png' ? 'PNG' : 'JPG'}: ${err?.message || 'o site bloqueia a leitura da imagem'}.`
      );
    } finally {
      setIsConvertingFormat(false);
    }
  };

  // Prompts so existem com analise de IA. Antes, sem IA, um texto fixo ("8k, volumetric...")
  // aparecia como se fosse o prompt reverso da imagem.
  const midjourneyPrompt = item.aiAnalysis?.imageToPrompt?.midjourney || '';
  const fluxPrompt = item.aiAnalysis?.imageToPrompt?.flux || '';
  const PROMPT_UNAVAILABLE = 'Indisponível: analise esta mídia com IA para gerar a descrição.';

  // Legenda LoRA com dados reais: descricao da propria midia + tags da IA (sem tags inventadas)
  // Mesma regra do ZIP em lote (src/utils/loraCaption.ts); sem IA, cai para alt/titulo (rotulado na tela).
  const loraCaption = buildLoraCaption(item.aiAnalysis) || item.alt || item.title || '';

  // Exportacao da paleta exibida (cores do conta-gotas + extraidas da imagem)
  const exportColors = [...pickedColors, ...palette].slice(0, 10).map((c) => ({ hex: c.hex }));
  const handleDownloadAse = () => {
    const bytes = paletteToAse(exportColors);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexus_paleta_${item.id}.ase`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[480px] bg-neutral-950/95 border-l border-white/10 shadow-2xl z-[75] backdrop-blur-2xl flex flex-col font-sans transition-all transform animate-in slide-in-from-right duration-200">
      
      {/* 1. Header com Seletor de Perfil Integrado */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-neutral-900/60">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-white" />
          <h3 className="text-sm font-bold text-white">Detalhes da mídia</h3>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-white/5 text-neutral-400 border border-white/10">
            {({ img: 'Imagem', gif: 'GIF', video: 'Vídeo', svg: 'SVG', audio: 'Áudio' } as Record<string, string>)[item.type] || item.type}
          </span>
        </div>

        <button
          onClick={onClose}
          aria-label="Fechar"
          title="Fechar"
          className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Workspace Profile Pills (Linear Style) */}
      <div className="px-4 py-2 bg-black/40 border-b border-white/5 flex items-center gap-1.5 overflow-x-auto">
        {(['user', 'artist', 'dev', 'researcher'] as const).map((ws) => {
          const labels = { user: 'Básico', artist: 'Criação', dev: 'Código', researcher: 'Pesquisa' };
          const isActive = workspace === ws;
          return (
            <button
              key={ws}
              onClick={() => onWorkspaceChange(ws)}
              className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive 
                  ? 'bg-white text-black shadow-sm' 
                  : 'bg-transparent text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {labels[ws]}
            </button>
          );
        })}
      </div>

      {/* 3. Media Preview Box */}
      <div className="p-4 border-b border-white/10 bg-neutral-900/30 flex items-center gap-3">
        <div className="w-20 h-20 rounded-xl overflow-hidden border border-white/10 bg-black/60 shrink-0 flex items-center justify-center">
          {item.type === 'video' ? (
            <video src={item.src} className="w-full h-full object-cover" muted playsInline />
          ) : (
            <img src={item.src} alt={item.title} className="w-full h-full object-cover" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-xs font-bold text-white truncate mb-1">
            {displayTitleOf(item)}
          </h4>
          <p className="text-xs font-mono text-neutral-400 truncate mb-2">
            {item.width && item.height ? `${item.width} × ${item.height} px` : 'Dimensões desconhecidas'} • {item.sourceDomain || 'Web'}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onDownload(item)}
              className="px-2.5 py-1 rounded-md bg-white hover:bg-neutral-200 text-neutral-950 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Baixar</span>
            </button>
            <a
              href={item.src}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-neutral-200 text-xs font-medium flex items-center gap-1 transition-all"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Abrir em nova aba</span>
            </a>
          </div>
        </div>
      </div>

      {/* 4. Body Content — Adaptável por Perfil */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* Cópias da mesma imagem na lista (depois de "Encontrar repetidas"), em todos os perfis */}
        {item.repostGroup && (
          <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2" data-testid="repost-details">
            <h5 className="text-xs font-bold text-white">
              Esta imagem aparece {item.repostGroup.size} vezes nesta lista
            </h5>
            <p className="text-xs text-neutral-400 leading-relaxed">
              {item.repostGroup.earliestId !== null
                ? 'A mais antiga é só entre as mídias capturadas aqui; isso não prova quem publicou primeiro na internet.'
                : item.repostGroup.datedCount < 2
                  ? 'Não dá para saber quem postou primeiro: a página não mostrou data comparável em ao menos duas cópias.'
                  : 'Não dá para saber quem postou primeiro: as cópias mais antigas têm a mesma data.'}
            </p>
            <ul className="space-y-1.5">
              {item.repostGroup.copies.map((copy) => (
                <li
                  key={copy.id}
                  className={`p-2 rounded-lg border text-xs flex items-start gap-2 ${
                    copy.id === item.id ? 'bg-white/5 border-white/20' : 'bg-black/40 border-white/5'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {copy.profileUrl ? (
                        <a
                          href={copy.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-neutral-100 hover:underline truncate"
                        >
                          {copy.authorName || 'Autor não identificado'}
                        </a>
                      ) : (
                        <span className="font-semibold text-neutral-300 truncate">{copy.authorName || 'Autor não identificado'}</span>
                      )}
                      {copy.isEarliest && (
                        <span className="px-1.5 rounded-full bg-white text-black font-semibold">Mais antiga</span>
                      )}
                      {copy.id === item.id && <span className="text-neutral-500">esta</span>}
                    </div>
                    <span className="text-neutral-500 block">
                      {copy.publishedAtIso
                        ? new Date(copy.publishedAtIso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                        : 'Sem data comparável'}
                    </span>
                  </div>
                  {copy.postUrl && (
                    <a
                      href={copy.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir publicação"
                      title="Abrir publicação"
                      className="w-6 h-6 rounded-md hover:bg-white/10 text-neutral-400 hover:text-white flex items-center justify-center shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* WORKSPACE: USUÁRIO GERAL */}
        {workspace === 'user' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-zinc-300" />
                <span>Baixar em outro formato</span>
              </h5>
              <p className="text-xs text-neutral-400">
                Alguns programas não abrem WebP. Baixe no formato que preferir:
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  disabled={isConvertingFormat}
                  onClick={() => handleConvertDownload('image/png')}
                  className="flex-1 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 transition-all cursor-pointer"
                >
                  {isConvertingFormat ? 'Convertendo...' : 'Baixar como PNG'}
                </button>
                <button
                  disabled={isConvertingFormat}
                  onClick={() => handleConvertDownload('image/jpeg')}
                  className="flex-1 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 transition-all cursor-pointer"
                >
                  {isConvertingFormat ? 'Convertendo...' : 'Baixar como JPG'}
                </button>
              </div>
              {convertError && (
                <div role="alert" data-testid="convert-error" className="rounded-lg border border-red-800 bg-red-950/60 p-2 text-xs text-red-100 space-y-1.5">
                  <p>{convertError}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConvertError(null);
                        onDownload(item);
                      }}
                      className="px-2 py-1 rounded bg-red-900/60 hover:bg-red-900 border border-red-700 font-semibold"
                    >
                      Baixar original
                    </button>
                    <button type="button" onClick={() => setConvertError(null)} className="px-2 py-1 rounded hover:bg-white/10">
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {nativeCaps.hasFileSystemAccess && (
                <div className="pt-1.5 border-t border-white/5 space-y-1">
                  <button
                    disabled={isSavingDirect}
                    onClick={handleSaveDirectToDisk}
                    className="w-full py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-zinc-200 hover:text-white text-xs font-semibold border border-white/10 transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shadow-sm"
                    title="Escolher uma pasta do computador e salvar o arquivo nela"
                  >
                    <FolderDown className="w-3.5 h-3.5 text-zinc-300" />
                    <span>{isSavingDirect ? 'Salvando...' : 'Salvar em uma pasta...'}</span>
                  </button>
                  {saveStatusMessage && (
                    <p className="text-xs text-emerald-400 font-medium text-center">{saveStatusMessage}</p>
                  )}
                </div>
              )}
            </div>

            {item.type === 'video' && onTriggerPiP && (
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <PictureInPicture2 className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Janela flutuante</span>
                </h5>
                <p className="text-xs text-neutral-400">
                  Assista ao vídeo em uma janela flutuante enquanto usa outras abas:
                </p>
                <button
                  onClick={() => onTriggerPiP(item.elementId)}
                  className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                  <span>Abrir janela flutuante</span>
                </button>
              </div>
            )}

            {onAnalyzeAI && (
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Analisar com IA</span>
                </h5>
                <p className="text-xs text-neutral-400">
                  Descreve a cena e sugere categorias e tags.
                </p>
                <button
                  onClick={() => onAnalyzeAI(item)}
                  className="w-full py-2 rounded-lg bg-white hover:bg-neutral-200 text-black text-xs font-bold shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Analisar com IA</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* WORKSPACE: ARTISTA & DESIGN */}
        {workspace === 'artist' && (
          <div className="space-y-3">
            {/* Paleta de Cores */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Paleta de cores ({palette.length + pickedColors.length} cores)</span>
                </h5>
                {nativeCaps.hasEyeDropper && (
                  <button
                    onClick={handlePickColor}
                    className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-zinc-200 hover:text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95"
                    title="Escolher a cor de qualquer ponto da tela"
                  >
                    <Pipette className="w-3.5 h-3.5 text-zinc-300" />
                    <span>Conta-gotas da tela</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-2 pt-1">
                {[...pickedColors, ...palette].slice(0, 10).map((c, i) => (
                  <button
                    key={i}
                    onClick={() => handleCopy(c.hex, `hex-${i}`)}
                    className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-black/50 border border-white/10 hover:border-white/40 transition-all cursor-pointer group"
                    aria-label={`Copiar cor ${c.hex}`}
                    title={`Copiar cor ${c.hex} (${c.hsl})`}
                  >
                    <div className="w-full h-6 rounded border border-white/20" style={{ backgroundColor: c.hex }} />
                    <span className="text-xs font-mono text-neutral-300 flex items-center justify-center">
                      {copiedKey === `hex-${i}` ? <Check className="w-2.5 h-2.5 text-white" /> : c.hex}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Exportacao da paleta e transparencia verificada */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2" data-testid="palette-export">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportColors.length === 0}
                  onClick={() => handleCopy(paletteToCssVariables(exportColors), 'css-vars')}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-zinc-200 border border-white/10 text-xs font-semibold disabled:opacity-40"
                >
                  {copiedKey === 'css-vars' ? 'Copiado!' : 'Copiar variáveis CSS'}
                </button>
                <button
                  type="button"
                  disabled={exportColors.length === 0}
                  onClick={handleDownloadAse}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-zinc-200 border border-white/10 text-xs font-semibold disabled:opacity-40"
                >
                  Baixar paleta .ase
                </button>
              </div>
              <p className="text-xs text-neutral-400" data-testid="alpha-info">
                Transparência: {alphaInfo || 'não se aplica a este tipo de mídia'}
              </p>
            </div>

            {/* Prompts Reversos. Sem analise: um bloco so, com a acao que resolve (antes: dois blocos
                "Indisponivel" sem botao, um beco sem saida) */}
            {!midjourneyPrompt && !fluxPrompt ? (
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2" data-testid="prompts-empty">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Descrições para IA de imagem (Midjourney e Flux)</span>
                </h5>
                <p className="text-xs text-neutral-400">
                  A análise de IA desta imagem gera as duas descrições, com iluminação, enquadramento e parâmetros de proporção.
                </p>
                {onAnalyzeAI ? (
                  <button
                    type="button"
                    onClick={() => onAnalyzeAI(item)}
                    className="w-full py-2 rounded-lg bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Analisar com IA</span>
                  </button>
                ) : (
                  <p className="text-xs text-neutral-500">{PROMPT_UNAVAILABLE}</p>
                )}
              </div>
            ) : (
              <>
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Descrição para IA de imagem · Midjourney v6</span>
                </h5>
                <button
                  onClick={() => handleCopy(midjourneyPrompt, 'mj')}
                  disabled={!midjourneyPrompt}
                  className="text-xs text-zinc-400 hover:text-white hover:underline flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none"
                >
                  {copiedKey === 'mj' ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'mj' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <p className="text-xs font-mono text-neutral-300 bg-black/60 p-2.5 rounded-lg border border-white/5 max-h-24 overflow-y-auto leading-relaxed">
                {midjourneyPrompt || <span className="font-sans text-neutral-500">{PROMPT_UNAVAILABLE}</span>}
              </p>
            </div>

                <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Descrição para IA de imagem · Flux.1 / SDXL</span>
                </h5>
                <button
                  onClick={() => handleCopy(fluxPrompt, 'flux')}
                  disabled={!fluxPrompt}
                  className="text-xs text-zinc-400 hover:text-white hover:underline flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none"
                >
                  {copiedKey === 'flux' ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'flux' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <p className="text-xs font-mono text-neutral-300 bg-black/60 p-2.5 rounded-lg border border-white/5 max-h-24 overflow-y-auto leading-relaxed">
                {fluxPrompt || <span className="font-sans text-neutral-500">{PROMPT_UNAVAILABLE}</span>}
              </p>
            </div>
              </>
            )}
          </div>
        )}

        {/* WORKSPACE: DESENVOLVEDOR */}
        {workspace === 'dev' && (
          <div className="space-y-3">
            {/* SVG Cleaner */}
            {item.type === 'svg' && svgError && (
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 text-xs text-amber-300">{svgError}</div>
            )}
            {item.type === 'svg' && svgOpt && (
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Code className="w-3.5 h-3.5 text-zinc-300" />
                    <span>{svgOpt.engine === 'svgo' ? `SVG otimizado (SVGO ${svgOpt.engineVersion})` : 'SVG com limpeza simples (o SVGO falhou)'}</span>
                  </h5>
                  <span className="text-xs font-mono text-zinc-300">
                    -{svgOpt.reductionPercentage}% ({svgOpt.inputBytes} → {svgOpt.outputBytes} bytes)
                  </span>
                </div>
                {svgOpt.error && <p className="text-xs text-amber-300/90">Motivo: {svgOpt.error}</p>}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => handleCopy(svgOpt.cleanSvg, 'svg-clean')}
                    className="flex-1 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 transition-all flex items-center justify-center gap-1"
                  >
                    <Copy className="w-3 h-3 text-zinc-300" />
                    <span>{copiedKey === 'svg-clean' ? 'Copiado!' : 'Copiar SVG'}</span>
                  </button>
                  <button
                    onClick={() => handleCopy(svgOpt.reactComponent, 'svg-jsx')}
                    className="flex-1 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 transition-all flex items-center justify-center gap-1"
                  >
                    <Code className="w-3 h-3 text-zinc-300" />
                    <span>{copiedKey === 'svg-jsx' ? 'Copiado!' : 'Copiar JSX'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* CSS to Tailwind v4 */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Estilos em Tailwind</span>
                </h5>
                {tailwindClasses && (
                  <button
                    onClick={() => handleCopy(tailwindClasses, 'tailwind')}
                    className="text-xs text-zinc-400 hover:text-white hover:underline flex items-center gap-1"
                  >
                    {copiedKey === 'tailwind' ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'tailwind' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                )}
              </div>
              {tailwindClasses ? (
                <p className="text-xs font-mono text-neutral-300 bg-black/60 p-2 rounded-lg border border-white/5">
                  {tailwindClasses}
                </p>
              ) : (
                <p className="text-xs text-neutral-400" data-testid="tailwind-status">
                  {stylesError || 'Pedindo à página os estilos do elemento...'}
                </p>
              )}
            </div>

            {/* LoRA Dataset Caption Generator */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-zinc-300" />
                <span>Legenda para treino de IA (.txt)</span>
              </h5>
              <p className="text-xs text-neutral-400">
                {item.aiAnalysis?.caption || item.aiAnalysis?.tags?.length
                  ? 'Legenda com a descrição da mídia e as tags da análise de IA:'
                  : 'Sem análise de IA: a legenda usa só a descrição da própria mídia (alt/título).'}
              </p>
              <button
                disabled={!loraCaption}
                title={loraCaption ? loraCaption : 'Mídia sem descrição e sem tags de IA'}
                onClick={() => {
                  const blob = new Blob([loraCaption], { type: 'text/plain' });
                  const link = document.createElement('a');
                  const url = URL.createObjectURL(blob);
                  link.href = url;
                  link.download = `${(item.title || 'asset').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80)}.txt`;
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
                className="w-full py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium border border-neutral-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar legenda .txt</span>
              </button>
            </div>
          </div>
        )}

        {/* WORKSPACE: BUSCA, PROVENIÊNCIA & FORENSE OSINT */}
        {workspace === 'researcher' && (
          <div className="space-y-3">
            {/* 1. Contexto Social & Origem da Postagem */}
            {(item.contextualData?.author || item.contextualData?.caption || item.sourceDomain) && (
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-zinc-300" />
                    <span>Publicação original</span>
                  </h5>
                  {item.postUrl && (
                    <a
                      href={item.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-zinc-400 hover:text-white hover:underline flex items-center gap-1"
                    >
                      <span>Abrir publicação</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>

                {/* Autor & Timestamp */}
                {item.contextualData?.author && (() => {
                  const author = item.contextualData.author;
                  const displayName = author.name || author.handle || 'Autor não identificado';
                  const initial = (author.name || author.handle || 'U').trim()[0] || 'U';
                  const identity = (
                    <>
                      {author.avatar ? (
                        <img
                          src={author.avatar}
                          alt="Foto do autor"
                          className="w-6 h-6 rounded-full object-cover border border-white/10"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-300 text-xs font-bold">
                          {initial}
                        </div>
                      )}
                      <div className="truncate">
                        <span className="text-xs font-semibold text-white truncate block">{displayName}</span>
                        {author.handle && (
                          <span className="text-xs text-neutral-400 block font-mono">{author.handle}</span>
                        )}
                      </div>
                    </>
                  );
                  // Sem perfil capturado o autor continua texto: link morto seria pior que nada.
                  return author.profileUrl ? (
                    <a
                      href={author.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Abrir perfil de ${displayName}`}
                      className="flex items-center gap-2 pt-0.5 hover:bg-white/5 rounded-lg -mx-1 px-1 py-0.5 transition-colors"
                    >
                      {identity}
                      <ExternalLink className="w-3 h-3 text-neutral-500 shrink-0 ml-auto" />
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 pt-0.5">{identity}</div>
                  );
                })()}

                {/* Badge se for anexo de comentário */}
                {item.contextualData?.isCommentAttachment && (
                  <div className="p-2 rounded-lg bg-neutral-900 border border-white/15 text-xs text-neutral-300 flex items-start gap-2">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 text-zinc-300 mt-0.5" />
                    <div>
                      <span className="font-bold block text-white">Foto enviada em um comentário:</span>
                      <p className="italic text-neutral-300 leading-relaxed">
                        "{item.contextualData.parentCommentText || 'Comentário da comunidade'}"
                      </p>
                    </div>
                  </div>
                )}

                {/* Legenda / Post Caption */}
                {item.contextualData?.caption && (
                  <div className="space-y-1">
                    <span className="text-xs text-neutral-400 font-medium">Legenda da publicação:</span>
                    <p className="text-xs text-neutral-200 bg-black/60 p-2.5 rounded-lg border border-white/5 max-h-24 overflow-y-auto leading-relaxed select-text">
                      {item.contextualData.caption}
                    </p>
                  </div>
                )}

                {/* Links associados à mídia */}
                {item.contextualData?.links && item.contextualData.links.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-white/5" data-testid="media-links">
                    <span className="text-xs text-neutral-400 font-medium flex items-center gap-1">
                      <LinkIcon className="w-3 h-3 text-zinc-300" />
                      <span>Links desta mídia ({item.contextualData.links.length})</span>
                    </span>
                    <div className="space-y-1.5">
                      {(showAllMediaLinks ? item.contextualData.links : item.contextualData.links.slice(0, 3)).map((link) => (
                        <div
                          key={link.url}
                          data-testid="media-link"
                          className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-start gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-xs text-neutral-400 block">{MEDIA_LINK_LABELS[link.kind]}</span>
                            <span className="text-xs text-neutral-200 block truncate" title={link.label}>
                              {link.label}
                            </span>
                            <span className="text-xs text-neutral-500 font-mono block truncate" title={link.url}>
                              {hostAndPathOf(link.url)}
                            </span>
                            {(() => {
                              const params = trackingParamsOf(link.url);
                              return params.length > 0 ? (
                                <span
                                  className="text-xs text-amber-300 block"
                                  title="Parâmetro que identifica de onde veio o clique. Não prova que é anúncio."
                                >
                                  Rastreamento: {params.join(', ')}
                                </span>
                              ) : null;
                            })()}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopy(link.url, `link-${link.url}`)}
                              aria-label="Copiar link"
                              title="Copiar link"
                              className="w-6 h-6 rounded-md hover:bg-white/10 text-neutral-400 hover:text-white flex items-center justify-center transition-colors"
                            >
                              {copiedKey === `link-${link.url}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </button>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Abrir link em nova aba"
                              title="Abrir em nova aba"
                              className="w-6 h-6 rounded-md hover:bg-white/10 text-neutral-400 hover:text-white flex items-center justify-center transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                    {item.contextualData.links.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllMediaLinks((v) => !v)}
                        aria-expanded={showAllMediaLinks}
                        className="text-xs text-neutral-400 hover:text-white hover:underline"
                      >
                        {showAllMediaLinks
                          ? 'Ver menos'
                          : `Ver mais ${item.contextualData.links.length - 3} link(s)`}
                      </button>
                    )}
                  </div>
                )}

                {/* Texto ao redor da mídia na página */}
                {item.contextualData?.surroundingText && (
                  <details className="pt-1 border-t border-white/5">
                    <summary className="text-xs text-neutral-400 font-medium cursor-pointer hover:text-neutral-200">
                      Texto ao redor
                    </summary>
                    <p className="mt-1.5 text-xs text-neutral-300 bg-black/60 p-2.5 rounded-lg border border-white/5 max-h-24 overflow-y-auto leading-relaxed select-text">
                      {item.contextualData.surroundingText}
                    </p>
                  </details>
                )}

                {/* Honestidade: bloco existe porque há domínio, mas a página não trouxe contexto algum. */}
                {!item.contextualData?.author
                  && !item.contextualData?.caption
                  && !item.contextualData?.links?.length
                  && !item.contextualData?.commentsSample?.length
                  && !item.contextualData?.surroundingText && (
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Esta página não trazia autor nem links junto desta mídia.
                  </p>
                )}

                {/* Comentários da Comunidade */}
                {item.contextualData?.commentsSample && item.contextualData.commentsSample.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-white/5">
                    <span className="text-xs text-neutral-400 font-medium flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-zinc-300" />
                      <span>Comentários na página ({item.contextualData.commentsSample.length})</span>
                    </span>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                      {item.contextualData.commentsSample.map((c, idx) => (
                        <div key={idx} className="p-1.5 rounded-lg bg-black/40 border border-white/5 text-xs">
                          <div className="flex items-center justify-between font-semibold text-neutral-300">
                            <span>{c.author}</span>
                            {c.timeAgo && <span className="text-xs text-neutral-500">{c.timeAgo}</span>}
                          </div>
                          <p className="text-neutral-400 mt-0.5 select-text">{c.text}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. Dorks & Consultas OSINT Automatizadas */}
            {(() => {
              const dorks = generateOSINTDorks(item);
              return dorks.length > 0 ? (
                <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-zinc-300" />
                      <span>Pesquisas prontas ({dorks.length})</span>
                    </h5>
                  </div>
                  <div className="space-y-1.5">
                    {dorks.slice(0, 4).map((dork, idx) => (
                      <div key={idx} className="p-1.5 rounded-lg bg-black/60 border border-white/5 flex items-center justify-between gap-2">
                        <div className="truncate flex-1">
                          <span className="text-xs text-neutral-400 block">{dork.label}</span>
                          <span className="text-xs font-mono text-neutral-200 select-all truncate block">
                            {dork.query}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleCopy(dork.query, `dork-sheet-${idx}`)}
                            className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white"
                            aria-label="Copiar pesquisa"
                            title="Copiar pesquisa"
                          >
                            {copiedKey === `dork-sheet-${idx}` ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                          </button>
                          <a
                            href={dork.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded hover:bg-neutral-800 text-zinc-300 hover:text-white"
                            aria-label="Abrir pesquisa em nova aba"
                            title="Abrir pesquisa em nova aba"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null;
            })()}

            {/* 3. Hash Forense SHA-256 */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <h5
                  className="text-xs font-bold text-white flex items-center gap-1.5"
                  title="Código único calculado a partir do conteúdo do arquivo. Se o arquivo mudar, o código muda."
                >
                  <Fingerprint className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Impressão digital do arquivo (SHA-256)</span>
                </h5>
                <button
                  onClick={() => handleCopy(sha256, 'sha256')}
                  className="text-xs text-zinc-400 hover:text-white hover:underline flex items-center gap-1"
                >
                  {copiedKey === 'sha256' ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'sha256' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <p className="text-xs font-mono text-zinc-300 bg-black/60 p-2 rounded-lg border border-white/5 break-all">
                {sha256}
              </p>
            </div>

            {/* 4. Metabusca Reversa */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-zinc-300" />
                <span>Buscar na web</span>
              </h5>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <a
                  href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(item.src)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 flex items-center justify-center gap-1 transition-all"
                >
                  <span>Google Lens</span>
                  <ExternalLink className="w-3 h-3 text-neutral-400" />
                </a>
                <a
                  href={`https://tineye.com/search?url=${encodeURIComponent(item.src)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 flex items-center justify-center gap-1 transition-all"
                >
                  <span>TinEye</span>
                  <ExternalLink className="w-3 h-3 text-neutral-400" />
                </a>
                <a
                  href={`https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(item.src)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 flex items-center justify-center gap-1 transition-all"
                >
                  <span>Yandex</span>
                  <ExternalLink className="w-3 h-3 text-neutral-400" />
                </a>
                <a
                  href={`https://web.archive.org/web/*/${encodeURIComponent(item.postUrl || item.sourceUrl || item.src)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-medium border border-neutral-700 flex items-center justify-center gap-1 transition-all"
                >
                  <span>Wayback Machine</span>
                  <ExternalLink className="w-3 h-3 text-neutral-400" />
                </a>
              </div>
            </div>

            {/* 5. Relatório Forense em Markdown */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-zinc-300" />
                <span>Relatório de origem</span>
              </h5>
              <button
                onClick={() => {
                  const authorStr = item.contextualData?.author ? `\n- **Autor da publicação:** ${item.contextualData.author.name} (${item.contextualData.author.handle || ''})` : '';
                  const profileStr = item.contextualData?.author?.profileUrl ? `\n- **Perfil de quem publicou:** ${item.contextualData.author.profileUrl}` : '';
                  const captionStr = item.contextualData?.caption ? `\n- **Legenda original:** ${item.contextualData.caption}` : '';
                  const commentNotice = item.contextualData?.isCommentAttachment ? `\n- **Comentário:** foto enviada em resposta de usuário: "${item.contextualData.parentCommentText}"` : '';
                  const linksStr = item.contextualData?.links?.length
                    ? `\n- **Links desta mídia:**${item.contextualData.links.map((l) => `\n  - ${MEDIA_LINK_LABELS[l.kind]}: [${l.label}](${l.url})`).join('')}`
                    : '';
                  const surroundingStr = item.contextualData?.surroundingText ? `\n- **Texto ao redor:** ${item.contextualData.surroundingText}` : '';
                  const mdReport = `### Relatório de origem: ${item.title || 'Mídia sem título'}\n- **Link de origem:** ${item.sourceUrl || item.src}\n- **Domínio:** ${item.sourceDomain || 'N/A'}${authorStr}${profileStr}${captionStr}${commentNotice}${linksStr}${surroundingStr}\n- **Impressão digital (SHA-256):** \`${sha256}\`\n- **Resolução:** ${item.width || 'N/A'}x${item.height || 'N/A'}\n- **Data da coleta (UTC):** ${new Date().toISOString()}\n\n![Mídia](${item.src})`;
                  handleCopy(mdReport, 'dossier');
                }}
                className="w-full py-2 rounded-lg bg-white hover:bg-neutral-200 text-black text-xs font-semibold border border-white flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedKey === 'dossier' ? 'Copiado!' : 'Copiar relatório de origem'}</span>
              </button>
            </div>

            {/* 6. Conhecimento Semântico & Citações Ontológicas */}
            <div className="p-3 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Citações e contexto</span>
                </h5>
                <span className="text-xs font-mono text-zinc-300 bg-neutral-800 px-1.5 py-0.5 rounded border border-neutral-700">
                  ABNT / APA / BibTeX
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Encontre o autor da frase no Wikidata, ideias relacionadas e citações prontas:
              </p>
              <button
                onClick={() => {
                  const candidateText = item.contextualData?.caption || item.contextualData?.parentCommentText || item.title || '';
                  if (onOpenKnowledgeModal) {
                    onOpenKnowledgeModal(candidateText);
                  }
                }}
                className="w-full py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold border border-neutral-700 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <Quote className="w-3.5 h-3.5" />
                <span>Buscar citações</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. Footer Bar */}
      <div className="p-3 border-t border-white/10 bg-black/60 flex items-center justify-between text-xs font-mono text-neutral-400">
        <details className="flex-1">
          <summary className="cursor-pointer font-sans">Detalhes técnicos</summary>
          <div className="mt-1.5 space-y-0.5 text-xs text-zinc-400">
            <p>Data (UTC): {new Date().toISOString().split('T')[0]}</p>
            <p>
              Recursos do navegador disponíveis: {[
                nativeCaps.hasEyeDropper ? 'conta-gotas (EyeDropper)' : '',
                nativeCaps.hasWebGpu ? 'aceleração gráfica (WebGPU)' : '',
                nativeCaps.hasFileSystemAccess ? 'salvar em pasta (File System Access)' : '',
                nativeCaps.hasGeminiNano ? 'IA local (Gemini Nano)' : '',
              ].filter(Boolean).join(', ') || 'nenhum'}
            </p>
            <p>ID da mídia: #{item.id}</p>
          </div>
        </details>
      </div>
    </div>
  );
};
