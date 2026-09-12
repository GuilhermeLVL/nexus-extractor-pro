import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Search, Globe, Shield, ExternalLink, Copy, Check, 
  FileText, Scan, Layers, Clock, Hash, FlipHorizontal, 
  Sparkles, Archive, Bookmark, Terminal, Compass, Palette, Eye,
  AlertTriangle, CheckCircle2, Download, Image as ImageIcon,
  Video, Play, Pause, SkipBack, SkipForward, Camera, Film, RefreshCw,
  Info, Zap, UserCheck, ScanFace, Users, Target, UserSearch
} from 'lucide-react';
import { MediaItem } from '../types';
import { generateOSINTDorks, getWaybackSaveUrl, getArchiveTodayUrl } from '../utils/forensicsAndProcessing';
import { 
  detectFacesInImage, 
  generateBiometricCrop, 
  scanMediaListForSamePerson, 
  DetectedFace, 
  CorrelatedMediaMatch 
} from '../utils/faceDetectionEngine';

interface ReverseSearchModalProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
  mediaList?: MediaItem[];
  initialCategory?: EngineCategory;
}

type EngineCategory = 'all' | 'web' | 'video' | 'facial' | 'art' | 'community' | 'archive' | 'forensic';

interface VideoKeyframe {
  id: string;
  url: string;
  timestamp: number;
  label: string;
  isYouTubeStill?: boolean;
}

export const ReverseSearchModal: React.FC<ReverseSearchModalProps> = ({
  item,
  isOpen,
  onClose,
  mediaList = [],
  initialCategory = 'all',
}) => {
  // Detect if item is a video or stream
  const isVideo = item?.type === 'video' || item?.type === 'hls' || 
    /\.(mp4|webm|ogv|m3u8)(\?.*)?$/i.test(item?.src || '') || 
    (item?.src || '').includes('googlevideo.com') ||
    (item?.src || '').includes('youtube.com') ||
    (item?.src || '').includes('youtu.be');

  // YouTube detection helper
  const getYouTubeId = (url?: string): string | null => {
    if (!url) return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/);
    return match ? match[1] : null;
  };
  const youtubeId = getYouTubeId(item?.src) || (item?.postUrl ? getYouTubeId(item.postUrl) : null);

  // Active target image state (can be switched to any video keyframe or remain as image)
  const [activeTargetUrl, setActiveTargetUrl] = useState<string>(
    item?.type === 'img' ? item.src : (item?.thumbSrc || '')
  );
  const [activeTimestamp, setActiveTimestamp] = useState<number | null>(null);
  const currentSearchUrl = activeTargetUrl || item?.thumbSrc || item?.src || '';

  // Video Keyframe Studio states
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [videoTime, setVideoTime] = useState<number>(0);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [keyframes, setKeyframes] = useState<VideoKeyframe[]>([]);
  const [isExtractingKeyframes, setIsExtractingKeyframes] = useState<boolean>(false);

  // General Reverse Search states
  const [sha256, setSha256] = useState<string>('Calculando hash...');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<EngineCategory>(initialCategory || 'all');
  const [isMirrored, setIsMirrored] = useState(false);
  const [isHighContrast, setIsHighContrast] = useState(false);
  const [popupBlockedWarning, setPopupBlockedWarning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  // Biometric Facial Intelligence States (I-XRAY Engine)
  const [detectedFaces, setDetectedFaces] = useState<DetectedFace[]>([]);
  const [selectedFaceId, setSelectedFaceId] = useState<string | null>(null);
  const [isDetectingFaces, setIsDetectingFaces] = useState<boolean>(false);
  const [biometricCropUrl, setBiometricCropUrl] = useState<string | null>(null);
  const [correlatedMatches, setCorrelatedMatches] = useState<CorrelatedMediaMatch[]>([]);
  const [isScanningSamePerson, setIsScanningSamePerson] = useState<boolean>(false);
  const [targetPersonName, setTargetPersonName] = useState<string>('');
  const [biometricPadding, setBiometricPadding] = useState<number>(0.28);

  // Sync initialCategory
  useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory, isOpen]);

  // Format seconds to mm:ss.ms
  const formatTimestamp = (seconds: number): string => {
    if (isNaN(seconds) || seconds < 0) return '00:00.0';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 10);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms}`;
  };

  // Compute SHA-256 for active target
  useEffect(() => {
    if (!isOpen || !item) return;

    async function calculateSha256() {
      const target = activeTargetUrl || item.thumbSrc || item.src;
      try {
        let buffer: ArrayBuffer | null = null;
        if (target.startsWith('data:')) {
          const base64Data = target.split(',')[1];
          const binaryStr = atob(base64Data);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
          buffer = bytes.buffer;
        } else {
          const res = await fetch(target, { mode: 'cors' });
          buffer = await res.arrayBuffer();
        }

        if (buffer) {
          const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
          setSha256(hex);
        }
      } catch {
        // Deterministic fallback based on target
        let h = 0x811c9dc5;
        const str = target;
        for (let i = 0; i < str.length; i++) {
          h ^= str.charCodeAt(i);
          h = Math.imul(h, 0x01000193);
        }
        setSha256(`sha256_mock_${Math.abs(h).toString(16).padStart(16, '0')}${Date.now().toString(16).slice(-8)}`);
      }
    }

    calculateSha256();
  }, [isOpen, item, activeTargetUrl]);

  // Video Keyframes Ingestion (YouTube or Auto-Extraction)
  useEffect(() => {
    if (!isOpen || !item || !isVideo) return;

    if (youtubeId) {
      // YouTube Video: Instant extraction of official stills generated by Google's ingest pipeline
      const ytStills: VideoKeyframe[] = [
        { id: 'yt_hq', url: `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`, timestamp: 0, label: 'Poster HQ', isYouTubeStill: true },
        { id: 'yt_max', url: `https://img.youtube.com/vi/${youtubeId}/maxresdefault.jpg`, timestamp: 0, label: 'Banner Full HD', isYouTubeStill: true },
        { id: 'yt_1', url: `https://img.youtube.com/vi/${youtubeId}/1.jpg`, timestamp: 1, label: 'Inicio (25%)', isYouTubeStill: true },
        { id: 'yt_2', url: `https://img.youtube.com/vi/${youtubeId}/2.jpg`, timestamp: 2, label: 'Meio (50%)', isYouTubeStill: true },
        { id: 'yt_3', url: `https://img.youtube.com/vi/${youtubeId}/3.jpg`, timestamp: 3, label: 'Fim (75%)', isYouTubeStill: true },
      ];
      setKeyframes(ytStills);
      if (!activeTargetUrl || activeTargetUrl === item.src) {
        setActiveTargetUrl(ytStills[0].url);
      }
    } else {
      // HTML5 Video: Trigger auto-extraction when metadata is ready
      extractKeyframesFromVideo(item.src);
    }
  }, [isOpen, item, isVideo, youtubeId]);

  // Automatic Keyframe Extraction across video timeline (InVID / Bellingcat standard)
  const extractKeyframesFromVideo = async (videoSrc: string) => {
    setIsExtractingKeyframes(true);
    try {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;

      let srcToLoad = videoSrc;
      video.src = srcToLoad;

      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => resolve(), 3500);
        video.onloadedmetadata = () => {
          clearTimeout(timeout);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timeout);
          if (!srcToLoad.includes('/api/proxy-media')) {
            video.src = `/api/proxy-media?url=${encodeURIComponent(videoSrc)}`;
          }
          resolve();
        };
      });

      const dur = video.duration || 10;
      setVideoDuration(dur);

      const canvas = document.createElement('canvas');
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 360;
      canvas.width = Math.min(w, 1280);
      canvas.height = Math.min(h, 720);
      const ctx = canvas.getContext('2d');

      if (!ctx) return;

      // Extract 7 keyframes distributed across the video
      const ratios = [0.05, 0.18, 0.35, 0.50, 0.65, 0.80, 0.95];
      const extracted: VideoKeyframe[] = [];

      for (let i = 0; i < ratios.length; i++) {
        const time = Math.max(0.1, dur * ratios[i]);
        video.currentTime = time;
        await new Promise<void>((res) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            res();
          };
          video.addEventListener('seeked', onSeeked);
          setTimeout(res, 600);
        });

        try {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          extracted.push({
            id: `kf_${i}_${Date.now()}`,
            url: dataUrl,
            timestamp: time,
            label: formatTimestamp(time),
          });
        } catch (err) {
          console.warn('CORS tainted canvas while extracting keyframe:', err);
        }
      }

      if (extracted.length > 0) {
        setKeyframes(extracted);
        if (!activeTargetUrl || activeTargetUrl === item.src) {
          setActiveTargetUrl(extracted[0].url);
          setActiveTimestamp(extracted[0].timestamp);
        }
      }
    } catch (err) {
      console.warn('Erro ao extrair keyframes automaticamente:', err);
    } finally {
      setIsExtractingKeyframes(false);
    }
  };

  // Capture Exact Current Frame from the interactive video player
  const handleCaptureCurrentFrame = async () => {
    const video = videoRef.current;
    if (!video) return;

    try {
      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      const time = video.currentTime;
      const newKf: VideoKeyframe = {
        id: `manual_${Date.now()}`,
        url: dataUrl,
        timestamp: time,
        label: `Frame ${formatTimestamp(time)}`,
      };

      setKeyframes(prev => [newKf, ...prev]);
      setActiveTargetUrl(dataUrl);
      setActiveTimestamp(time);

      // Copy PNG blob directly to clipboard so user can press Ctrl+V immediately
      const isBlobCopied = await copyImageBlobToClipboard(dataUrl);

      setStatusMessage({
        type: 'success',
        text: isBlobCopied
          ? `Fotograma capturado em [${formatTimestamp(time)}] e copiado para a Area de Transferencia (Ctrl + V).`
          : `Fotograma capturado em [${formatTimestamp(time)}] e definido como alvo de busca reversa.`
      });
      setTimeout(() => setStatusMessage(null), 5500);
    } catch (err) {
      console.error('Falha ao capturar frame atual:', err);
      setStatusMessage({
        type: 'info',
        text: 'Nao foi possivel ler os pixels do frame devido a restricoes CORS da origem. Usando thumbnail alternativo.'
      });
      setTimeout(() => setStatusMessage(null), 4000);
    }
  };

  // Step video frame forward or backward
  const stepVideo = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const newTime = Math.max(0, Math.min(videoDuration || 9999, video.currentTime + seconds));
    video.currentTime = newTime;
    setVideoTime(newTime);
  };

  const toggleVideoPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsVideoPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsVideoPlaying(false);
    }
  };

  const handleSelectKeyframe = (kf: VideoKeyframe) => {
    setActiveTargetUrl(kf.url);
    setActiveTimestamp(kf.timestamp);
    copyImageBlobToClipboard(kf.url);
    setStatusMessage({
      type: 'success',
      text: `Fotograma [${kf.label}] selecionado e copiado para o Clipboard (Ctrl + V).`
    });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  // Biometric Face Scanning & Processing (I-XRAY Engine)
  const runFacialScan = async (sourceUrl: string) => {
    setIsDetectingFaces(true);
    try {
      const faces = await detectFacesInImage(sourceUrl);
      setDetectedFaces(faces);
      if (faces.length > 0) {
        setSelectedFaceId(faces[0].id);
        const crop = await generateBiometricCrop(sourceUrl, faces[0].box, {
          padding: biometricPadding,
          enhanceContrast: true,
          outputSize: 512,
        });
        setBiometricCropUrl(crop);
      } else {
        setSelectedFaceId(null);
        setBiometricCropUrl(null);
      }
    } catch (err) {
      console.error('Falha ao detectar faces:', err);
    } finally {
      setIsDetectingFaces(false);
    }
  };

  const handleSelectFace = async (face: DetectedFace) => {
    setSelectedFaceId(face.id);
    try {
      const target = currentSearchUrl;
      const crop = await generateBiometricCrop(target, face.box, {
        padding: biometricPadding,
        enhanceContrast: true,
        outputSize: 512,
      });
      setBiometricCropUrl(crop);
    } catch (err) {
      console.error('Falha ao recortar face:', err);
    }
  };

  const handleApplyBiometricCropAsTarget = () => {
    if (!biometricCropUrl) return;
    setActiveTargetUrl(biometricCropUrl);
    copyImageBlobToClipboard(biometricCropUrl);
    setStatusMessage({
      type: 'success',
      text: 'Retrato biometrico 1:1 definido como alvo ativo e copiado para a Area de Transferencia (Ctrl + V).'
    });
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const handleScanPageForSamePerson = async () => {
    const selectedFace = detectedFaces.find(f => f.id === selectedFaceId) || detectedFaces[0];
    if (!selectedFace) return;
    setIsScanningSamePerson(true);
    try {
      const matches = await scanMediaListForSamePerson(selectedFace, currentSearchUrl, mediaList);
      setCorrelatedMatches(matches);
      setStatusMessage({
        type: 'info',
        text: matches.length > 0 
          ? `${matches.length} midia(s) com correlacao visual de perfil encontradas na pagina atual.`
          : 'Nenhuma outra ocorrencia compativel encontrada na lista de midias.'
      });
      setTimeout(() => setStatusMessage(null), 4500);
    } catch (err) {
      console.error('Falha ao buscar mesma pessoa na pagina:', err);
    } finally {
      setIsScanningSamePerson(false);
    }
  };

  const generatePersonDorks = (name: string) => {
    if (!name.trim()) return [];
    const clean = encodeURIComponent(`"${name.trim()}"`);
    return [
      {
        platform: 'LinkedIn',
        url: `https://www.google.com/search?q=site:linkedin.com/in/+${clean}`,
        desc: 'Perfil profissional, empresa e historico',
      },
      {
        platform: 'Instagram',
        url: `https://www.google.com/search?q=site:instagram.com+${clean}`,
        desc: 'Fotos e perfil social',
      },
      {
        platform: 'X (Twitter)',
        url: `https://www.google.com/search?q=site:x.com+OR+site:twitter.com+${clean}`,
        desc: 'Publicacoes e mencoes',
      },
      {
        platform: 'Registros & Noticias',
        url: `https://www.google.com/search?q=${clean}+news+OR+article+OR+interview+OR+biography`,
        desc: 'Aparicoes na imprensa e artigos',
      },
    ];
  };

  // Auto-scan faces when switching to facial category
  useEffect(() => {
    if (!isOpen || activeCategory !== 'facial') return;
    if (detectedFaces.length === 0 && !isDetectingFaces) {
      runFacialScan(currentSearchUrl);
    }
  }, [isOpen, activeCategory, currentSearchUrl]);

  if (!isOpen) return null;

  // Active target URL for reverse search
  const encodedUrl = encodeURIComponent(currentSearchUrl);
  const dorks = generateOSINTDorks(item);

  const engines = [
    // 1. Midia Multimodal & Web Global
    {
      id: 'google',
      name: 'Google Lens',
      category: 'web' as EngineCategory,
      desc: 'Reconhece produtos, locações, marcas, pontos de referência e faz OCR com tradução',
      url: `https://lens.google.com/uploadbyurl?url=${encodedUrl}`,
      badge: 'Multimodal',
      method: 'url' as const,
      color: 'from-blue-600 to-cyan-600',
    },
    {
      id: 'yandex',
      name: 'Yandex Visual Search',
      category: 'web' as EngineCategory,
      desc: 'Líder em encontrar arquitetura de fundo, interiores, mobília e rostos mesmo em ângulos oblíquos',
      url: `https://yandex.com/images/search?rpt=imageview&url=${encodedUrl}`,
      badge: 'Cenários & Rostos',
      method: 'url' as const,
      color: 'from-sky-600 to-blue-600',
    },
    {
      id: 'tineye',
      name: 'TinEye Reverse Search',
      category: 'web' as EngineCategory,
      desc: 'Padrão ouro para data pioneira. Se o site de origem bloquear o link direto, cole com Ctrl+V na página.',
      url: `https://tineye.com/search/?url=${encodedUrl}`,
      badge: 'Data Pioneira & Resolução',
      method: 'hybrid' as const,
      color: 'from-amber-600 to-yellow-600',
    },
    {
      id: 'bing',
      name: 'Bing Visual Search',
      category: 'web' as EngineCategory,
      desc: 'Excelente identificação de marcos comerciais, arquitetura ocidental e OCR embutido',
      url: `https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIVSP&sbisrc=UrlPaste&q=imgurl:${encodedUrl}`,
      badge: 'Marcos & OCR',
      method: 'url' as const,
      color: 'from-cyan-600 to-blue-700',
    },
    {
      id: 'baidu',
      name: 'Baidu Visual Search',
      category: 'web' as EngineCategory,
      desc: 'Maior buscador da Ásia. Pressione Ctrl+V ou clique no ícone da câmera para colar a imagem copiada.',
      url: `https://image.baidu.com/`,
      badge: 'Upload / Ctrl+V',
      method: 'upload' as const,
      color: 'from-blue-700 to-cyan-800',
    },

    // 2. IA Facial & Biometria OSINT (No purple: using sleek cyan/emerald/neutral)
    {
      id: 'lenso',
      name: 'Lenso.ai (IA Facial & Locais)',
      category: 'facial' as EngineCategory,
      desc: 'Redes neurais para cruzar pessoas e duplicatas. Pressione Ctrl+V ou use a imagem copiada.',
      url: `https://lenso.ai/pt`,
      badge: 'Upload / Ctrl+V',
      method: 'upload' as const,
      color: 'from-cyan-600 to-blue-600',
    },
    {
      id: 'facecheck',
      name: 'FaceCheck.ID (Verificação)',
      category: 'facial' as EngineCategory,
      desc: 'Busca biométrica especializada em registros abertos. Pressione Ctrl+V na página ou arraste a imagem.',
      url: `https://facecheck.id/`,
      badge: 'Biometria (Upload / Ctrl+V)',
      method: 'upload' as const,
      color: 'from-emerald-600 to-teal-600',
    },
    {
      id: 'pimeyes',
      name: 'PimEyes (Indexador Global)',
      category: 'facial' as EngineCategory,
      desc: 'Varredura biométrica em notícias, artigos e blogs. Pressione Ctrl+V na página para colar a foto.',
      url: `https://pimeyes.com/en`,
      badge: 'Biometria (Upload / Ctrl+V)',
      method: 'upload' as const,
      color: 'from-blue-600 to-teal-600',
    },
    {
      id: 'search4faces',
      name: 'Search4faces (Redes & TikTok)',
      category: 'facial' as EngineCategory,
      desc: 'Varredura biométrica em perfis do TikTok, VKontakte, Odnoklassniki e plataformas sociais abertas.',
      url: `https://search4faces.com/`,
      badge: 'Social & Redes',
      method: 'upload' as const,
      color: 'from-cyan-600 to-sky-700',
    },

    // 3. Ferramentas Especializadas em Video & Animacao
    {
      id: 'tracemoe',
      name: 'Trace.moe (WhatAnime)',
      category: 'video' as EngineCategory,
      desc: 'Identifica o anime, número do episódio e o minuto/segundo exato da cena do vídeo',
      url: `https://trace.moe/?url=${encodedUrl}`,
      badge: 'Episódio & Timestamp',
      method: 'url' as const,
      color: 'from-cyan-600 to-blue-600',
    },
    {
      id: 'amnesty',
      name: 'Amnesty YouTube DataViewer',
      category: 'video' as EngineCategory,
      desc: 'OSINT para vídeos: extrai timestamp de upload exato em UTC e gera busca reversa de todos os thumbnails',
      url: `https://citizenevidence.amnestyusa.org/`,
      badge: 'OSINT Vídeo',
      method: 'url' as const,
      color: 'from-amber-600 to-yellow-600',
    },
    {
      id: 'invid',
      name: 'InVID / WeVerify Fact-Checking',
      category: 'video' as EngineCategory,
      desc: 'Padrão europeu da AFP e Reuters para checagem de vídeos virais, cortes e desinformação',
      url: `https://www.invid-project.eu/tools-and-services/invid-verification-plugin/`,
      badge: 'Fact-Check Vídeo',
      method: 'url' as const,
      color: 'from-blue-700 to-cyan-700',
    },

    // 4. Arte, Ilustracoes & Anime
    {
      id: 'saucenao',
      name: 'SauceNAO (Pixiv & ArtStation)',
      category: 'art' as EngineCategory,
      desc: 'O padrão dos artistas para encontrar autores originais no Pixiv, Twitter, DeviantArt',
      url: `https://saucenao.com/search.php?url=${encodedUrl}`,
      badge: 'Artistas & Fontes',
      method: 'url' as const,
      color: 'from-amber-600 to-orange-600',
    },
    {
      id: 'ascii2d',
      name: 'Ascii2d (Arte Japonesa)',
      category: 'art' as EngineCategory,
      desc: 'Excelente para ilustrações conceituais, mangás e fanarts de artistas independentes',
      url: `https://ascii2d.net/search/url/${encodedUrl}`,
      badge: 'Ilustrações',
      method: 'url' as const,
      color: 'from-blue-600 to-cyan-600',
    },

    // 5. Comunidades & Foruns
    {
      id: 'repostsleuth',
      name: 'Reddit Repost Sleuth',
      category: 'community' as EngineCategory,
      desc: 'Localiza todas as postagens do Reddit onde a imagem já circulou e desmentidos da comunidade',
      url: `https://repostsleuth.com/search?url=${encodedUrl}`,
      badge: 'Histórico Reddit',
      method: 'url' as const,
      color: 'from-orange-600 to-amber-600',
    },
    {
      id: 'pinterest',
      name: 'Pinterest Visual Search',
      category: 'community' as EngineCategory,
      desc: 'Identifica pranchas visuais, catálogos de moda, design de interiores e fontes criativas',
      url: `https://www.pinterest.com/search/pins/?q=${encodedUrl}`,
      badge: 'Tendências Visuais',
      method: 'url' as const,
      color: 'from-rose-600 to-orange-600',
    },

    // 6. Arquivos Historicos & Preservacao
    {
      id: 'wayback',
      name: 'Wayback Machine (Histórico)',
      category: 'archive' as EngineCategory,
      desc: 'Consulta snapshots passados para descobrir se a página existia e o que foi alterado ou apagado',
      url: `https://web.archive.org/web/*/${encodedUrl}`,
      badge: 'Linha do Tempo',
      method: 'url' as const,
      color: 'from-sky-600 to-blue-600',
    },
    {
      id: 'archive_today',
      name: 'Archive.today (Preservação)',
      category: 'archive' as EngineCategory,
      desc: 'Salva páginas contra paywalls e preserva postagens antes que sejam deletadas pelos autores',
      url: getArchiveTodayUrl(item.postUrl || item.sourceUrl || item.src),
      badge: 'Snapshot Permanente',
      method: 'url' as const,
      color: 'from-emerald-600 to-teal-600',
    },

    // 7. Forense & Deteccao de Manipulacao
    {
      id: 'fotoforensics',
      name: 'FotoForensics (Análise ELA)',
      category: 'forensic' as EngineCategory,
      desc: 'Error Level Analysis (ELA) para detectar colagens, elementos adicionados e edições no Photoshop',
      url: `https://fotoforensics.com/analysis.php?url=${encodedUrl}`,
      badge: 'Forense de Compressão',
      method: 'url' as const,
      color: 'from-cyan-600 to-blue-600',
    },
  ];

  const filteredEngines = engines.filter((e) => {
    if (activeCategory === 'all') return true;
    return e.category === activeCategory;
  });

  const copyImageBlobToClipboard = async (imageUrl: string): Promise<boolean> => {
    try {
      let blob: Blob | null = null;
      if (imageUrl.startsWith('data:')) {
        const parts = imageUrl.split(',');
        const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
        const bstr = atob(parts[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        blob = new Blob([u8arr], { type: mime });
      } else {
        try {
          const res = await fetch(imageUrl, { mode: 'cors' });
          if (res.ok) blob = await res.blob();
        } catch {}

        if (!blob) {
          try {
            const proxyRes = await fetch(`/api/proxy-media?url=${encodeURIComponent(imageUrl)}`);
            if (proxyRes.ok) blob = await proxyRes.blob();
          } catch {}
        }

        if (!blob) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = imageUrl;
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
          });
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 400;
          canvas.height = img.naturalHeight || 400;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
          }
        }
      }

      if (blob) {
        if (blob.type !== 'image/png') {
          const bmp = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bmp.width;
          canvas.height = bmp.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(bmp, 0, 0);
            blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
          }
        }

        if (blob && navigator.clipboard?.write) {
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob })
          ]);
          return true;
        }
      }
    } catch (err) {
      console.warn('Erro ao copiar blob de imagem para o clipboard:', err);
    }

    try {
      await navigator.clipboard.writeText(imageUrl);
      return false;
    } catch {
      return false;
    }
  };

  const handleCopyImageForPaste = async () => {
    const isBlobCopied = await copyImageBlobToClipboard(currentSearchUrl);
    setCopiedKey('target_image');
    setStatusMessage({
      type: 'success',
      text: isBlobCopied
        ? 'Fotograma copiado para a Area de Transferencia. Pressione Ctrl + V em servicos como PimEyes, FaceCheck, TinEye ou Baidu.'
        : 'Link do alvo copiado para a Area de Transferencia.'
    });
    setTimeout(() => {
      setCopiedKey(null);
      setStatusMessage(null);
    }, 5500);
  };

  const handleDownloadTargetImage = async () => {
    try {
      if (currentSearchUrl.startsWith('data:')) {
        const a = document.createElement('a');
        a.href = currentSearchUrl;
        a.download = `frame_${isVideo ? 'video' : 'imagem'}_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setStatusMessage({
          type: 'success',
          text: 'Fotograma baixado. Agora voce pode arrasta-lo diretamente para qualquer motor de busca.',
        });
        setTimeout(() => setStatusMessage(null), 4000);
        return;
      }

      let blob: Blob | null = null;
      try {
        const res = await fetch(currentSearchUrl, { mode: 'cors' });
        if (res.ok) blob = await res.blob();
      } catch {}
      if (!blob) {
        const res = await fetch(`/api/proxy-media?url=${encodeURIComponent(currentSearchUrl)}`);
        if (res.ok) blob = await res.blob();
      }
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `alvo_busca_reversa_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setStatusMessage({
          type: 'success',
          text: 'Imagem baixada. Agora voce pode arrasta-la diretamente para qualquer motor de busca.',
        });
        setTimeout(() => setStatusMessage(null), 4000);
        return;
      }
    } catch {}
    const a = document.createElement('a');
    a.href = currentSearchUrl;
    a.target = '_blank';
    a.download = 'alvo_busca_reversa.png';
    a.click();
  };

  const handleEngineClick = (engine: typeof engines[0]) => {
    copyImageBlobToClipboard(currentSearchUrl);

    const chromeApi = typeof window !== 'undefined' ? (window as any).chrome : null;
    if (Boolean(chromeApi?.runtime?.id) && chromeApi?.storage?.local) {
      chromeApi.storage.local.set({
        nexus_pending_search: {
          imageUrl: currentSearchUrl,
          engineId: engine.id,
          timestamp: Date.now(),
        }
      });
    }

    if (engine.method === 'upload' || engine.method === 'hybrid') {
      setStatusMessage({
        type: 'info',
        text: `Imagem copiada para o Clipboard. No ${engine.name}, pressione Ctrl + V para colar e buscar instantaneamente.`
      });
      setTimeout(() => setStatusMessage(null), 6000);
    }
  };

  const handleOpenAllEngines = () => {
    setPopupBlockedWarning(false);
    copyImageBlobToClipboard(currentSearchUrl);

    const chromeApi = typeof window !== 'undefined' ? (window as any).chrome : null;
    const isExtension = Boolean(chromeApi?.runtime?.id);

    if (isExtension && chromeApi?.storage?.local) {
      chromeApi.storage.local.set({
        nexus_pending_search: {
          imageUrl: currentSearchUrl,
          timestamp: Date.now(),
        }
      });
    }

    if (isExtension && chromeApi?.runtime?.sendMessage) {
      try {
        chromeApi.runtime.sendMessage(
          {
            action: 'OPEN_SEARCH_TABS',
            urls: filteredEngines.map((e) => e.url),
          },
          (res: any) => {
            if (res && res.success) {
              setStatusMessage({
                type: 'success',
                text: `Abrindo ${filteredEngines.length} motores em segundo plano. Frame copiado para o Clipboard (Ctrl+V).`
              });
              setTimeout(() => setStatusMessage(null), 5000);
              return;
            }
            executeWebBatchOpen();
          }
        );
        return;
      } catch (err) {
        console.warn('Erro na extensao, usando fallback web:', err);
        executeWebBatchOpen();
        return;
      }
    }

    executeWebBatchOpen();
  };

  const executeWebBatchOpen = () => {
    let openedCount = 0;
    let blocked = false;

    if (filteredEngines.length > 0) {
      try {
        const firstW = window.open(filteredEngines[0].url, '_blank', 'noopener,noreferrer');
        if (firstW && !firstW.closed && typeof firstW.closed !== 'undefined') {
          openedCount++;
        } else {
          blocked = true;
        }
      } catch {
        blocked = true;
      }
    }

    for (let i = 1; i < filteredEngines.length; i++) {
      try {
        const w = window.open(filteredEngines[i].url, '_blank', 'noopener,noreferrer');
        if (!w || w.closed || typeof w.closed === 'undefined') {
          blocked = true;
        } else {
          openedCount++;
        }
      } catch {
        blocked = true;
      }
    }

    if (blocked || openedCount < filteredEngines.length) {
      setPopupBlockedWarning(true);
      setStatusMessage({
        type: 'info',
        text: openedCount > 0
          ? `Disparado para ${openedCount} motor(es). O navegador bloqueou abas adicionais por protecao de pop-up. Imagem copiada no Clipboard (Ctrl+V).`
          : 'O navegador bloqueou a abertura de novas abas. Permita pop-ups para este site nas configuracoes do navegador.'
      });
    } else {
      setStatusMessage({
        type: 'success',
        text: `Todas as ${openedCount} abas de busca foram abertas com sucesso. Imagem copiada para o Clipboard (Ctrl+V).`
      });
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  const handleOpenTopEngines = () => {
    setPopupBlockedWarning(false);
    copyImageBlobToClipboard(currentSearchUrl);

    const topEngines = filteredEngines.slice(0, 3);
    const chromeApi = typeof window !== 'undefined' ? (window as any).chrome : null;
    const isExtension = Boolean(chromeApi?.runtime?.id);

    if (isExtension && chromeApi?.storage?.local) {
      chromeApi.storage.local.set({
        nexus_pending_search: {
          imageUrl: currentSearchUrl,
          timestamp: Date.now(),
        }
      });
    }

    if (isExtension && chromeApi?.runtime?.sendMessage) {
      chromeApi.runtime.sendMessage({
        action: 'OPEN_SEARCH_TABS',
        urls: topEngines.map((e) => e.url),
      });
      setStatusMessage({
        type: 'success',
        text: 'Abrindo Top 3 Motores (Google Lens, Yandex, TinEye) em segundo plano. Imagem copiada para o Clipboard (Ctrl+V).',
      });
      setTimeout(() => setStatusMessage(null), 4000);
      return;
    }

    let opened = 0;
    topEngines.forEach((e) => {
      try {
        const w = window.open(e.url, '_blank', 'noopener,noreferrer');
        if (w) opened++;
      } catch {}
    });

    if (opened < topEngines.length) {
      setPopupBlockedWarning(true);
    }

    setStatusMessage({
      type: 'info',
      text: `Top 3 motores acionados (${opened} aberto(s)). Imagem copiada para a Area de Transferencia (Ctrl+V).`,
    });
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const handleCopyAllUrls = () => {
    const textToCopy = filteredEngines.map((e) => `${e.name}:\n${e.url}`).join('\n\n');
    copyToClipboard(textToCopy, 'all_urls');
    setStatusMessage({
      type: 'success',
      text: `${filteredEngines.length} links copiados para a area de transferencia.`,
    });
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const forensicDossier = `### Dossie de Coleta Forense & OSINT (Nexus Extractor)
- **Titulo do Ativo:** ${item.title || item.alt || 'Asset sem titulo'}
- **URL Canonica:** ${item.src}
- **Fotograma de Busca:** ${activeTimestamp !== null ? `Timestamp ${formatTimestamp(activeTimestamp)}` : 'Frame/Imagem Canonica'}
- **Hash Criptografico (SHA-256):** \`${sha256}\`
- **Resolucao:** ${item.width || 'Auto'} x ${item.height || 'Auto'} px
- **Formato:** ${item.type.toUpperCase()}
- **Origem / Dominio:** ${item.sourceDomain || 'Web'}
- **Autor da Postagem:** ${item.contextualData?.author?.name || 'Nao identificado'} ${item.contextualData?.author?.handle ? `(${item.contextualData?.author?.handle})` : ''}
- **Legenda Original Extraida:** ${item.contextualData?.caption || 'Nenhuma'}
- **Data & Hora de Extracao (UTC):** ${new Date().toISOString()}
- **User-Agent:** \`${navigator.userAgent}\`

---
*Relatorio gerado automaticamente para preservacao de cadeia de custodia.*`;

  return (
    <div className="fixed inset-0 z-[1000000] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200 font-sans">
      <div className="w-full max-w-4xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
              isVideo 
                ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400' 
                : 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400'
            }`}>
              {isVideo ? <Film className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>
                  {isVideo ? 'Estudio de Busca Reversa por Video & Keyframes' : 'Metabusca Reversa & Inteligencia OSINT'}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-800 text-cyan-400 border border-neutral-700">
                  {engines.length} Motores & Servicos
                </span>
                {isVideo && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-800 text-amber-400 border border-amber-500/30">
                    Padrao InVID / WeVerify
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-neutral-400">
                {isVideo 
                  ? 'Decomposicao de video em fotogramas-chave, scrubber de precisao e analise de proveniencia'
                  : 'Rastreamento de proveniencia, verificacao facial, arquivos historicos e analise forense'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">

          {/* Video Keyframe Studio (Visible when media is a video or stream) */}
          {isVideo && (
            <div className="p-4 rounded-xl bg-neutral-950 border border-cyan-500/30 shadow-lg shadow-black/40 space-y-3.5 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-neutral-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-cyan-400" />
                  <span className="font-bold text-white text-xs">
                    Estudio de Extracao de Fotogramas-Chave (Video Keyframes)
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-neutral-300">
                    {keyframes.length} {keyframes.length === 1 ? 'frame' : 'frames disponiveis'}
                  </span>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => extractKeyframesFromVideo(item.src)}
                    disabled={isExtractingKeyframes}
                    className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-cyan-300 border border-cyan-500/30 text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    title="Extrair novos keyframes distribuidos pela timeline do video"
                  >
                    <RefreshCw className={`w-3 h-3 ${isExtractingKeyframes ? 'animate-spin' : ''}`} />
                    <span>{isExtractingKeyframes ? 'Extraindo...' : 'Re-extrair Keyframes'}</span>
                  </button>
                </div>
              </div>

              {/* Video Player & Scrubbing Timeline */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* Embedded HTML5 Video Player */}
                <div className="md:col-span-6 bg-black rounded-xl border border-neutral-800 overflow-hidden relative group/player flex items-center justify-center max-h-[220px]">
                  <video
                    ref={videoRef}
                    src={item.src.includes('.m3u8') ? undefined : item.src}
                    crossOrigin="anonymous"
                    playsInline
                    preload="metadata"
                    onTimeUpdate={() => {
                      if (videoRef.current) setVideoTime(videoRef.current.currentTime);
                    }}
                    onLoadedMetadata={() => {
                      if (videoRef.current) setVideoDuration(videoRef.current.duration || 0);
                    }}
                    onEnded={() => setIsVideoPlaying(false)}
                    className="max-h-[220px] max-w-full object-contain"
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {/* Play/Pause Overlay Indicator */}
                  <button
                    type="button"
                    onClick={toggleVideoPlay}
                    className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer opacity-0 group-hover/player:opacity-100"
                  >
                    {isVideoPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                  </button>

                  <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-md text-[9px] font-mono text-cyan-300 border border-white/10">
                    {formatTimestamp(videoTime)} / {formatTimestamp(videoDuration)}
                  </div>
                </div>

                {/* Scrubber & Frame-Accurate Capture Controls */}
                <div className="md:col-span-6 space-y-3">
                  <div>
                    <div className="flex justify-between items-center text-[11px] mb-1">
                      <span className="font-semibold text-neutral-300">Posicao no Video</span>
                      <span className="font-mono text-cyan-400 font-bold">
                        {formatTimestamp(videoTime)} / {formatTimestamp(videoDuration)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max={videoDuration || 100}
                      step="0.05"
                      value={videoTime}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setVideoTime(val);
                        if (videoRef.current) videoRef.current.currentTime = val;
                      }}
                      className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-neutral-800 rounded-full appearance-none"
                    />
                  </div>

                  {/* Micro Stepping Buttons */}
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => stepVideo(-1)}
                        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 font-mono text-[10px] flex items-center gap-0.5 cursor-pointer"
                        title="Voltar 1 segundo"
                      >
                        <SkipBack className="w-2.5 h-2.5" />
                        <span>-1s</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepVideo(-0.04)}
                        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 font-mono text-[10px] cursor-pointer"
                        title="Voltar 1 fotograma (~0.04s)"
                      >
                        -1 frame
                      </button>
                      <button
                        type="button"
                        onClick={toggleVideoPlay}
                        className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        {isVideoPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                        <span>{isVideoPlaying ? 'Pausar' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepVideo(0.04)}
                        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 font-mono text-[10px] cursor-pointer"
                        title="Avancar 1 fotograma (~0.04s)"
                      >
                        +1 frame
                      </button>
                      <button
                        type="button"
                        onClick={() => stepVideo(1)}
                        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 font-mono text-[10px] flex items-center gap-0.5 cursor-pointer"
                        title="Avancar 1 segundo"
                      >
                        <span>+1s</span>
                        <SkipForward className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>

                  {/* Primary CTA: Capture Current Exact Frame */}
                  <button
                    type="button"
                    onClick={handleCaptureCurrentFrame}
                    className="w-full py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 transition-all active:scale-95 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-neutral-950" />
                    <span>Capturar Fotograma Atual (Ctrl + V)</span>
                  </button>
                  <p className="text-[10px] text-neutral-400 text-center leading-tight">
                    Pausa o vídeo no instante exato, extrai o quadro em resolução nativa e copia para a Área de Transferência.
                  </p>
                </div>
              </div>

              {/* Horizontal Keyframes Carousel Strip */}
              {keyframes.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                    Fotogramas Extraidos (Clique para Selecionar e Pesquisar)
                  </span>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-2 pt-1 scrollbar-thin">
                    {keyframes.map((kf) => {
                      const isSelected = activeTargetUrl === kf.url;
                      return (
                        <div
                          key={kf.id}
                          onClick={() => handleSelectKeyframe(kf)}
                          className={`relative group shrink-0 w-28 h-18 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-cyan-400 ring-2 ring-cyan-400/30 scale-105 shadow-md shadow-cyan-500/20'
                              : 'border-neutral-800 hover:border-neutral-600 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={kf.url}
                            alt={kf.label}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-black/80 backdrop-blur-xs px-1.5 py-0.5 flex items-center justify-between text-[9px] font-mono text-neutral-300">
                            <span className="truncate">{kf.label}</span>
                            {isSelected && <Check className="w-2.5 h-2.5 text-cyan-400 shrink-0" />}
                          </div>
                          {kf.isYouTubeStill && (
                            <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-neutral-800/90 border border-neutral-700 text-[8px] font-bold text-neutral-300">
                              YouTube Still
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Top Bar: Preview & Pre-Search Toolkit */}
          <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row items-center gap-4">
            <div className="relative w-24 h-24 rounded-lg bg-black border border-neutral-800 overflow-hidden shrink-0 flex items-center justify-center">
              <img
                src={currentSearchUrl}
                alt="Alvo de busca"
                className={`max-w-full max-h-full object-contain transition-all ${
                  isMirrored ? 'scale-x-[-1]' : ''
                } ${isHighContrast ? 'contrast-200 grayscale' : ''}`}
              />
              {(isMirrored || isHighContrast) && (
                <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-cyan-600/90 text-[8px] font-bold text-white">
                  Filtro Ativo
                </span>
              )}
              {isVideo && activeTimestamp !== null && (
                <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-neutral-800 text-[8px] font-bold font-mono text-cyan-300 border border-cyan-500/30">
                  {formatTimestamp(activeTimestamp)}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-1.5 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h4 className="font-bold text-white text-xs truncate max-w-[280px]">
                  {isVideo 
                    ? (activeTimestamp !== null ? `Fotograma em [${formatTimestamp(activeTimestamp)}]` : (item.title || 'Video Selecionado'))
                    : (item.title || item.alt || 'Asset Visual Selecionado')}
                </h4>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-neutral-400">
                  {item.width || 'Auto'}x{item.height || 'Auto'}px
                </span>
                {isVideo && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-amber-300 border border-neutral-700">
                    VIDEO
                  </span>
                )}
              </div>
              <p className="text-[11px] text-neutral-400">
                {item.contextualData?.author?.name ? `Publicado por @${item.contextualData.author.name} • ` : ''}
                {item.sourceDomain || 'Origem Web'}
              </p>

              {/* Pre-Search Manipulations */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsMirrored(!isMirrored)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-all cursor-pointer ${
                    isMirrored
                      ? 'bg-cyan-600 border-cyan-500 text-white'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
                  }`}
                  title="Inverte horizontalmente para burlar filtros de evasão de busca"
                >
                  <FlipHorizontal className="w-3 h-3" />
                  <span>Espelhar (Mirror)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsHighContrast(!isHighContrast)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-all cursor-pointer ${
                    isHighContrast
                      ? 'bg-cyan-600 border-cyan-500 text-white'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
                  }`}
                  title="Aumenta contraste e converte para tons de cinza para destacar textos de fundo"
                >
                  <Eye className="w-3 h-3" />
                  <span>Alto Contraste</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyImageForPaste}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 border border-cyan-500/40 bg-neutral-900 text-cyan-300 hover:bg-neutral-800 transition-all cursor-pointer"
                  title="Copia o frame para a Área de Transferência para colar com Ctrl+V"
                >
                  {copiedKey === 'target_image' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>Copiar Frame (Ctrl+V)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTargetImage}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white transition-all cursor-pointer"
                  title="Baixa o fotograma para o seu dispositivo"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar Frame</span>
                </button>
                <a
                  href={getWaybackSaveUrl(item.postUrl || item.sourceUrl || item.src)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white transition-all"
                  title="Salva uma cópia permanente no Internet Archive antes que a página seja apagada"
                >
                  <Archive className="w-3 h-3" />
                  <span>Snapshot (Wayback)</span>
                </a>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenTopEngines}
                className="px-3 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-cyan-300 border border-cyan-500/30 hover:border-cyan-400/50 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-sm"
                title="Abre os 3 motores mais essenciais (Google Lens, Yandex e TinEye)"
              >
                <Zap className="w-3.5 h-3.5 text-cyan-400" />
                <span>Top 3 Motores</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAllEngines}
                className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all active:scale-95 whitespace-nowrap cursor-pointer"
                title="Abre todos os motores de busca reversa correspondentes à categoria selecionada"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir ({filteredEngines.length}) Motores</span>
              </button>

              <button
                type="button"
                onClick={handleCopyAllUrls}
                className="p-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 transition-all active:scale-95 cursor-pointer flex items-center justify-center"
                title="Copiar todos os links de busca para a área de transferência"
              >
                {copiedKey === 'all_urls' ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Real-Time Status Notification */}
          {statusMessage && (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-all animate-in fade-in duration-200 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-neutral-950 border-cyan-500/40 text-cyan-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                )}
                <span>{statusMessage.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Browser Popup Blocker Explainer Banner */}
          {popupBlockedWarning && (
            <div className="p-3.5 rounded-xl bg-neutral-950 border border-amber-500/40 text-neutral-200 space-y-2.5 animate-in fade-in duration-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-xs text-amber-300">
                      O navegador bloqueou a abertura de multiplas abas simultaneas
                    </p>
                    <button
                      type="button"
                      onClick={() => setPopupBlockedWarning(false)}
                      className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Por protecao padrao contra janelas pop-up, navegadores permitem apenas 1 aba nova por clique em paginas web comuns.
                  </p>
                  <div className="text-[11px] bg-neutral-900 border border-neutral-800 p-2.5 rounded-lg space-y-1 text-neutral-300">
                    <p className="font-semibold text-neutral-200">
                      Como desbloquear para abrir todos os {filteredEngines.length} motores em 1 clique:
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-neutral-400 pl-1">
                      <li>
                        Verifique o icone de Pop-up Bloqueado no canto direito da barra de enderecos.
                      </li>
                      <li>
                        Clique nele e selecione Sempre permitir pop-ups e redirecionamentos.
                      </li>
                      <li>
                        Clique em Concluido e pressione novamente o botao Abrir Motores.
                      </li>
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Method Explanation Guide Banner */}
          <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-neutral-300">
            <div className="flex items-start sm:items-center gap-2">
              <Info className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <span className="font-semibold text-white mr-2">
                  {isVideo ? 'Investigacao em Videos:' : 'Modos de Busca:'}
                </span>
                <span className="text-neutral-400">
                  {isVideo ? (
                    <>
                      Motores <strong className="text-neutral-200">Web</strong> buscam o fotograma selecionado. Motores de <strong className="text-neutral-200">Biometria</strong> operam via Area de Transferencia: o Nexus copia o frame capturado para colar com <kbd className="px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-700 font-mono text-cyan-300 text-[10px]">Ctrl + V</kbd> na pagina aberta.
                    </>
                  ) : (
                    <>
                      Motores <strong className="text-neutral-200">Web</strong> buscam via URL direta. Motores de <strong className="text-neutral-200">Biometria (PimEyes, FaceCheck, Lenso, Baidu)</strong> operam via Area de Transferencia: o Nexus copia a foto para colar com <kbd className="px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-700 font-mono text-cyan-300 text-[10px]">Ctrl + V</kbd> ou arrastar.
                    </>
                  )}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyImageForPaste}
              className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-cyan-300 border border-cyan-500/30 font-semibold text-[10px] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Copy className="w-3 h-3" />
              <span>Copiar Frame (Ctrl+V)</span>
            </button>
          </div>

          {/* Category Filter Tabs (Clean Lucide Icons, Unified Cyan/Neutral Accent, No Emojis, No Purple) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Todos ({engines.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('web')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'web'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web & Multimodal (5)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('video')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'video'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>OSINT Video & Animes (3)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('facial')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'facial'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <ScanFace className="w-3.5 h-3.5" />
              <span>Biometria & Pessoas ({engines.filter(e => e.category === 'facial').length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('art')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'art'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Arte & Ilustracoes (2)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('community')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'community'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Comunidades (2)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('archive')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'archive'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arquivos Web (2)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('forensic')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeCategory === 'forensic'
                  ? 'bg-cyan-500 text-neutral-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Forense ELA (1)</span>
            </button>
          </div>

          {/* Estacao de Biometria e Identificacao Facial (I-XRAY Engine) */}
          {activeCategory === 'facial' && (
            <div className="p-4 rounded-xl bg-neutral-950 border border-cyan-500/40 shadow-xl shadow-black/50 space-y-4 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <ScanFace className="w-4 h-4 text-cyan-400" />
                  <div>
                    <h4 className="font-bold text-white text-xs flex items-center gap-2">
                      <span>Estacao de Biometria Facial & Identidade OSINT</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                        I-XRAY Vision
                      </span>
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      Deteccao por visao computacional, recorte biometrico 1:1 e cruzamento de perfis
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => runFacialScan(currentSearchUrl)}
                  disabled={isDetectingFaces}
                  className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-cyan-300 border border-cyan-500/30 text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isDetectingFaces ? 'animate-spin' : ''}`} />
                  <span>{isDetectingFaces ? 'Escaneando...' : 'Re-escanear Rostos'}</span>
                </button>
              </div>

              {/* Grid: Visualizador com Bounding Boxes Reais a esquerda, Retrato Biometrico a direita */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Visualizador da Imagem com Bounding Boxes Reais Interativos */}
                <div className="md:col-span-7 bg-black rounded-xl border border-neutral-800 p-2 flex flex-col items-center justify-center relative min-h-[220px] overflow-hidden">
                  <div className="relative inline-block max-w-full max-h-[260px]">
                    <img
                      src={currentSearchUrl}
                      alt="Alvo de Biometria"
                      className="max-h-[260px] max-w-full object-contain rounded select-none"
                    />

                    {/* Bounding Boxes Interativos dos Rostos Detectados */}
                    {detectedFaces.map((face) => {
                      const isSelected = selectedFaceId === face.id;
                      return (
                        <div
                          key={face.id}
                          onClick={() => handleSelectFace(face)}
                          style={{
                            left: `${face.box.x * 100}%`,
                            top: `${face.box.y * 100}%`,
                            width: `${face.box.width * 100}%`,
                            height: `${face.box.height * 100}%`,
                          }}
                          className={`absolute border-2 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-cyan-400 ring-2 ring-cyan-400/40 bg-cyan-500/15 z-20'
                              : 'border-neutral-500/70 hover:border-cyan-300/80 bg-black/20 z-10'
                          }`}
                          title={`Selecionar ${face.label || 'Rosto'} (Confianca: ${Math.round(face.confidence * 100)}%)`}
                        >
                          {/* Corner markers */}
                          <span className="absolute -top-1 -left-1 w-2 h-2 border-t-2 border-l-2 border-cyan-400" />
                          <span className="absolute -top-1 -right-1 w-2 h-2 border-t-2 border-r-2 border-cyan-400" />
                          <span className="absolute -bottom-1 -left-1 w-2 h-2 border-b-2 border-l-2 border-cyan-400" />
                          <span className="absolute -bottom-1 -right-1 w-2 h-2 border-b-2 border-r-2 border-cyan-400" />

                          {/* Badge de Rosto */}
                          <div className={`absolute -top-5 left-0 px-1.5 py-0.2 rounded text-[9px] font-mono whitespace-nowrap flex items-center gap-1 shadow-sm ${
                            isSelected
                              ? 'bg-cyan-500 text-neutral-950 font-bold'
                              : 'bg-neutral-900/90 text-neutral-300 border border-neutral-700'
                          }`}>
                            <span>{face.label}</span>
                            <span>{Math.round(face.confidence * 100)}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Footer do Visualizador */}
                  <div className="w-full flex items-center justify-between text-[10px] text-neutral-400 pt-2 px-1">
                    <span>
                      {detectedFaces.length === 0
                        ? 'Nenhum rosto isolado automaticamente.'
                        : `${detectedFaces.length} ${detectedFaces.length === 1 ? 'rosto detectado' : 'rostos detectados'}. Clique na caixa para focar.`}
                    </span>
                    <span className="font-mono text-cyan-400">
                      ICAO Biometric 1:1
                    </span>
                  </div>
                </div>

                {/* Retrato Biometrico Recortado (1:1 Crop) & Acoes */}
                <div className="md:col-span-5 bg-neutral-900/90 rounded-xl border border-neutral-800 p-3 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-neutral-200 uppercase tracking-wider flex items-center gap-1.5">
                        <ScanFace className="w-3.5 h-3.5 text-cyan-400" />
                        Retrato Biometrico (1:1)
                      </span>
                      {selectedFaceId && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-800 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                          <Check className="w-2.5 h-2.5" />
                          Pronto
                        </span>
                      )}
                    </div>

                    {/* Preview do Retrato 1:1 */}
                    <div className="w-32 h-32 mx-auto rounded-xl bg-black border-2 border-cyan-500/40 overflow-hidden relative shadow-md shadow-black/60 flex items-center justify-center">
                      {biometricCropUrl ? (
                        <img
                          src={biometricCropUrl}
                          alt="Retrato Biometrico"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center p-2 text-neutral-500 text-[10px]">
                          {isDetectingFaces ? 'Detectando...' : 'Nenhum recorte gerado'}
                        </div>
                      )}
                    </div>

                    {/* Controles de Margem da Testa/Queixo */}
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between text-[10px] text-neutral-400">
                        <span>Margem / Enquadramento:</span>
                        <span className="font-mono text-cyan-400">{Math.round(biometricPadding * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.10"
                        max="0.50"
                        step="0.02"
                        value={biometricPadding}
                        onChange={(e) => {
                          const newPad = parseFloat(e.target.value);
                          setBiometricPadding(newPad);
                          const face = detectedFaces.find(f => f.id === selectedFaceId) || detectedFaces[0];
                          if (face) {
                            generateBiometricCrop(currentSearchUrl, face.box, { padding: newPad }).then(setBiometricCropUrl);
                          }
                        }}
                        className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Acoes de Copia e Disparo */}
                  <div className="space-y-1.5 pt-2 border-t border-neutral-800">
                    <button
                      type="button"
                      onClick={() => {
                        if (biometricCropUrl) {
                          copyImageBlobToClipboard(biometricCropUrl);
                          setStatusMessage({
                            type: 'success',
                            text: 'Retrato biometrico copiado para a Area de Transferencia! Pressione Ctrl + V no PimEyes, FaceCheck ou Lenso.'
                          });
                          setTimeout(() => setStatusMessage(null), 5000);
                        }
                      }}
                      className="w-full py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Retrato (Ctrl + V)</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyBiometricCropAsTarget}
                        className="flex-1 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-medium border border-neutral-700 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        title="Define este recorte como a imagem padrao de todos os motores de busca reversa"
                      >
                        <Target className="w-3 h-3 text-cyan-400" />
                        <span>Usar como Alvo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (biometricCropUrl) {
                            const a = document.createElement('a');
                            a.href = biometricCropUrl;
                            a.download = `retrato_biometrico_${Date.now()}.png`;
                            a.click();
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-medium border border-neutral-700 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        title="Baixar imagem do recorte em alta resolucao"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Secao 2: Local Clustering ("Procurar Este Rosto nas Outras Fotos da Pagina") */}
              {mediaList && mediaList.length > 1 && (
                <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="font-bold text-neutral-200 text-xs">
                        Varredura de Identidade na Pagina ("Mesma Pessoa")
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleScanPageForSamePerson}
                      disabled={isScanningSamePerson}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-cyan-500/30 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
                    >
                      <UserSearch className={`w-3 h-3 ${isScanningSamePerson ? 'animate-spin' : ''}`} />
                      <span>{isScanningSamePerson ? 'Analisando...' : `Buscar nas outras ${mediaList.length - 1} midias`}</span>
                    </button>
                  </div>

                  {correlatedMatches.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-thin">
                      {correlatedMatches.map((m, idx) => (
                        <div
                          key={idx}
                          onClick={() => {
                            setActiveTargetUrl(m.media.src);
                            runFacialScan(m.media.src);
                          }}
                          className="shrink-0 w-24 h-24 rounded-lg bg-black border border-neutral-700 hover:border-cyan-400 overflow-hidden relative group cursor-pointer transition-all"
                          title={`${m.reason} (${Math.round(m.similarityScore * 100)}% de correlacao)`}
                        >
                          <img
                            src={m.media.thumbSrc || m.media.src}
                            alt="Match"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-black/85 px-1 py-0.5 text-[8px] font-mono text-cyan-300 flex items-center justify-between">
                            <span>#{idx + 1}</span>
                            <span>{Math.round(m.similarityScore * 100)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Secao 3: Dossie de Identidade I-XRAY & Dorks Sociais */}
              <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="font-bold text-neutral-200 text-xs">
                    Dossie de Identidade e Dorks Sociais (Estilo I-XRAY)
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400">
                  Apos encontrar o nome da pessoa no PimEyes ou FaceCheck, insira-o abaixo para gerar dorks investigativas instantaneas:
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={targetPersonName}
                    onChange={(e) => setTargetPersonName(e.target.value)}
                    placeholder="Nome completo ou @handle identificado (ex: Jane Doe)"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-black border border-neutral-800 text-white text-xs placeholder:text-neutral-600 focus:outline-none focus:border-cyan-500"
                  />
                  {targetPersonName.trim() && (
                    <button
                      type="button"
                      onClick={() => setTargetPersonName('')}
                      className="p-1.5 text-neutral-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {targetPersonName.trim() && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                    {generatePersonDorks(targetPersonName).map((dork, i) => (
                      <a
                        key={i}
                        href={dork.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg bg-neutral-950 border border-neutral-800 hover:border-cyan-500/50 hover:bg-neutral-900 transition-all group flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-between text-neutral-200 font-semibold text-[11px]">
                          <span>{dork.platform}</span>
                          <ExternalLink className="w-3 h-3 text-neutral-500 group-hover:text-cyan-400" />
                        </div>
                        <span className="text-[10px] text-neutral-400 line-clamp-1 mt-0.5">
                          {dork.desc}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Engine Grid Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {filteredEngines.map((engine) => (
              <a
                key={engine.id}
                href={engine.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleEngineClick(engine)}
                className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-cyan-500/40 hover:bg-neutral-900 transition-all flex flex-col justify-between group cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-white text-xs group-hover:text-cyan-300 transition-colors">
                      {engine.name}
                    </span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                      engine.method === 'upload'
                        ? 'bg-cyan-950/60 text-cyan-300 border-cyan-800/60'
                        : engine.method === 'hybrid'
                        ? 'bg-amber-950/60 text-amber-300 border-amber-800/60'
                        : 'bg-neutral-800 text-neutral-300 border-neutral-700'
                    }`}>
                      {engine.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed line-clamp-2">
                    {engine.desc}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[10px] text-cyan-400 font-semibold mt-3 pt-2 border-t border-neutral-900">
                  <span className="text-[10px] font-normal flex items-center gap-1">
                    {engine.method === 'upload' ? (
                      <span className="text-cyan-300 font-medium flex items-center gap-1">
                        <Copy className="w-2.5 h-2.5" />
                        <span>Abrir e colar frame (Ctrl+V)</span>
                      </span>
                    ) : engine.method === 'hybrid' ? (
                      <span className="text-amber-300 font-medium flex items-center gap-1">
                        <ExternalLink className="w-2.5 h-2.5" />
                        <span>Link direto (fallback Ctrl+V)</span>
                      </span>
                    ) : (
                      <span className="text-neutral-400 flex items-center gap-1">
                        <ExternalLink className="w-2.5 h-2.5" />
                        <span>Busca direta por URL</span>
                      </span>
                    )}
                  </span>
                  <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
              </a>
            ))}
          </div>

          {/* Automated OSINT Dorks & Boolean Search Queries */}
          {dorks.length > 0 && (
            <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  <span className="font-bold text-white text-xs">
                    Consultas Booleanas & Dorks Automatizados (Google / X / Reddit)
                  </span>
                </div>
                <span className="text-[10px] text-neutral-400 font-mono">Contexto semantico</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dorks.map((dork, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <div className="truncate flex-1">
                      <span className="text-[10px] text-neutral-400 block font-medium">{dork.label}</span>
                      <span className="text-[11px] font-mono text-neutral-200 select-all truncate block">
                        {dork.query}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(dork.query, `dork-${idx}`)}
                        className="p-1.5 rounded-md hover:bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
                        title="Copiar consulta"
                      >
                        {copiedKey === `dork-${idx}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      </button>
                      <a
                        href={dork.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-md hover:bg-neutral-800 text-cyan-400 hover:text-cyan-300"
                        title="Abrir busca"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Forensic Hash & Custody Dossier */}
          <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-white text-xs">Cadeia de Custodia & Hash Criptografico</span>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(forensicDossier, 'dossier')}
                className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs flex items-center gap-1.5 transition-colors border border-neutral-700 cursor-pointer"
              >
                {copiedKey === 'dossier' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedKey === 'dossier' ? 'Dossie Copiado' : 'Copiar Dossie Markdown'}</span>
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-between font-mono text-[11px]">
              <div className="truncate mr-2">
                <span className="text-neutral-400 mr-2">SHA-256:</span>
                <span className="text-emerald-400 select-all">{sha256}</span>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(sha256, 'sha256')}
                className="text-neutral-400 hover:text-white cursor-pointer"
                title="Copiar Hash"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-4 text-[10px] text-neutral-400 font-mono">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                UTC: {new Date().toISOString()}
              </span>
              <span>Dominio: {item.sourceDomain || 'web'}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400 font-sans">
          <span className="text-[11px] font-mono">Nexus OSINT & Investigation Suite v8.0</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-semibold transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
