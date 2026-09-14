import React, { useState, useEffect, useRef } from 'react';
import { 
  Volume2, VolumeX, FastForward, Rewind, Camera, Check, 
  Maximize2, Zap, Sparkles, FileText, Download, Repeat, Layers,
  Cpu
} from 'lucide-react';
import { webGpuEngine } from '../services/webGpuEngine';

interface UniversalVideoControllerProps {
  videoElement: HTMLVideoElement | null;
  onSnapshotTaken?: (blob: Blob, dataUrl: string) => void;
  className?: string;
  compact?: boolean;
}

export const UniversalVideoController: React.FC<UniversalVideoControllerProps> = ({
  videoElement,
  onSnapshotTaken,
  className = '',
  compact = false,
}) => {
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [audioBoost, setAudioBoost] = useState<number>(1.0); // 1.0x up to 3.0x (300%)
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [hasCaptured, setHasCaptured] = useState<boolean>(false);
  const [subtitlesAvailable, setSubtitlesAvailable] = useState<string[]>([]);
  const [extractedSubs, setExtractedSubs] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [transcriptionDone, setTranscriptionDone] = useState<boolean>(false);
  const [hasWebGpu, setHasWebGpu] = useState<boolean>(false);
  const [transcriptionError, setTranscriptionError] = useState<string | null>(null);
  
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);

  // Setup Audio Booster via Web Audio API (Language Reactor pattern)
  useEffect(() => {
    if (!videoElement) return;

    // Listen for current speed
    setPlaybackSpeed(videoElement.playbackRate || 1.0);
    setIsLooping(videoElement.loop || false);

    // Detect track elements or captions
    if (videoElement.textTracks && videoElement.textTracks.length > 0) {
      const trackList: string[] = [];
      for (let i = 0; i < videoElement.textTracks.length; i++) {
        const t = videoElement.textTracks[i];
        trackList.push(t.label || t.language || `Faixa ${i + 1}`);
      }
      setSubtitlesAvailable(trackList);
    }

    return () => {
      // Cleanup AudioContext on unmount
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        try {
          audioCtxRef.current.close();
        } catch {}
      }
    };
  }, [videoElement]);

  // Audio Booster Toggle / Adjust
  const handleBoostChange = (newGain: number) => {
    if (!videoElement) return;
    setAudioBoost(newGain);

    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const gain = ctx.createGain();
        const source = ctx.createMediaElementSource(videoElement);
        source.connect(gain);
        gain.connect(ctx.destination);

        audioCtxRef.current = ctx;
        gainNodeRef.current = gain;
        sourceNodeRef.current = source;
      }

      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume();
      }

      if (gainNodeRef.current) {
        gainNodeRef.current.gain.value = newGain;
      }
    } catch (err) {
      console.warn('AudioContext boost note:', err);
    }
  };

  // Frame Stepping (-1 / +1 Frame)
  const handleStepFrame = (frames: number) => {
    if (!videoElement) return;
    videoElement.pause();
    const fps = 30; // standard video fps baseline
    const step = frames * (1 / fps);
    videoElement.currentTime = Math.max(0, Math.min(videoElement.duration || 0, videoElement.currentTime + step));
  };

  // Cycle Speed
  const handleCycleSpeed = () => {
    if (!videoElement) return;
    const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0];
    const currIdx = speeds.indexOf(playbackSpeed);
    const nextSpeed = speeds[(currIdx + 1) % speeds.length];
    videoElement.playbackRate = nextSpeed;
    setPlaybackSpeed(nextSpeed);
  };

  // Capture Clean High-Res Frame (Snapshot)
  const handleCaptureFrame = () => {
    if (!videoElement) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoElement.videoWidth || 1920;
      canvas.height = videoElement.videoHeight || 1080;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      canvas.toBlob((blob) => {
        if (!blob) return;
        if (onSnapshotTaken) {
          onSnapshotTaken(blob, dataUrl);
        } else {
          // Direct download fallback
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `nexus_frame_${Math.floor(videoElement.currentTime * 1000)}ms.png`;
          a.click();
        }
        setHasCaptured(true);
        setTimeout(() => setHasCaptured(false), 2500);
      }, 'image/png');
    } catch (err) {
      console.error('Erro ao capturar frame do vídeo:', err);
    }
  };

  // A-B Looper
  const handleSetLoopPoint = (point: 'A' | 'B') => {
    if (!videoElement) return;
    const t = videoElement.currentTime;
    if (point === 'A') {
      setLoopA(t);
    } else {
      setLoopB(t);
    }
  };

  // Subtitle / Transcript Scraper
  const handleExtractCaptions = () => {
    if (!videoElement || !videoElement.textTracks) return;
    let gatheredText = '';

    for (let i = 0; i < videoElement.textTracks.length; i++) {
      const track = videoElement.textTracks[i];
      gatheredText += `=== Trilha #${i + 1}: ${track.label || track.language || 'Legenda'} ===\n`;
      if (track.cues) {
        for (let j = 0; j < track.cues.length; j++) {
          const textCue = track.cues[j] as VTTCue;
          gatheredText += `[${textCue.startTime.toFixed(2)}s -> ${textCue.endTime.toFixed(2)}s] ${textCue.text}\n`;
        }
      }
      gatheredText += '\n';
    }

    if (gatheredText.trim().length > 0) {
      setExtractedSubs(gatheredText);
      const blob = new Blob([gatheredText], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `video_transcricao_${Date.now()}.txt`;
      a.click();
    } else {
      alert('Nenhuma trilha de legenda nativa encontrada no elemento de vídeo.');
    }
  };

  // PiP toggle
  const handleTogglePiP = async () => {
    if (!videoElement) return;
    try {
      if (document.pictureInPictureElement === videoElement) {
        await document.exitPictureInPicture();
      } else {
        await videoElement.requestPictureInPicture();
      }
    } catch (err) {
      console.warn('PiP error:', err);
    }
  };

  // WebGPU Neural Audio Transcription (RNF-06)
  useEffect(() => {
    webGpuEngine.checkSupport().then(setHasWebGpu).catch(() => setHasWebGpu(false));
  }, []);

  const transcriptionAvailable = webGpuEngine.transcriptionImplemented;

  const handleTranscribeWebGpu = async () => {
    if (!videoElement || isTranscribing || !transcriptionAvailable) return;
    setIsTranscribing(true);
    setTranscriptionError(null);
    try {
      const src = videoElement.currentSrc || videoElement.src || '';
      const res = await webGpuEngine.transcribeAudio(src);
      setExtractedSubs(res.text);
      setTranscriptionDone(true);
      setTimeout(() => setTranscriptionDone(false), 3000);

      // Salva arquivo com resultado
      const blob = new Blob([`[Nexus Extractor Pro — Transcrição de Áudio (${res.engine.toUpperCase()})]\nData: ${new Date().toISOString()}\n\n${res.text}`], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nexus_audio_transcricao_${res.engine}.txt`;
      a.click();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha na transcrição.';
      setTranscriptionError(message);
      console.error('Falha na transcrição:', err);
    } finally {
      setIsTranscribing(false);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-neutral-950/90 border border-neutral-800 shadow-2xl text-xs backdrop-blur-md ${className}`}>
      {/* Frame Stepping */}
      <div className="flex items-center bg-neutral-900 rounded-lg p-0.5 border border-neutral-800">
        <button
          onClick={() => handleStepFrame(-1)}
          className="px-2 py-1 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center gap-1"
          title="Recuar 1 Frame Exato (←)"
        >
          <Rewind className="w-3 h-3" />
          <span>-1f</span>
        </button>
        <div className="w-[1px] h-3 bg-neutral-800" />
        <button
          onClick={() => handleStepFrame(1)}
          className="px-2 py-1 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center gap-1"
          title="Avançar 1 Frame Exato (→)"
        >
          <span>+1f</span>
          <FastForward className="w-3 h-3" />
        </button>
      </div>

      {/* Speed Looper */}
      <button
        onClick={handleCycleSpeed}
        className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-mono font-bold flex items-center gap-1 transition-colors cursor-pointer"
        title="Alternar Velocidade de Reprodução"
      >
        <Zap className="w-3 h-3 text-zinc-300" />
        <span>{playbackSpeed}x</span>
      </button>

      {/* Audio Booster 300% (Language Reactor Tech) */}
      <div className="flex items-center gap-1 bg-neutral-900 rounded-lg px-2 py-1 border border-neutral-800" title="Audio Booster via Web Audio API (Até 300% de volume)">
        <Volume2 className={`w-3.5 h-3.5 ${audioBoost > 1 ? 'text-white font-bold' : 'text-neutral-400'}`} />
        <select
          value={audioBoost}
          onChange={(e) => handleBoostChange(parseFloat(e.target.value))}
          className="bg-transparent text-neutral-200 text-[11px] font-mono font-semibold outline-none cursor-pointer"
        >
          <option value="1.0" className="bg-neutral-900 text-white">100% (Normal)</option>
          <option value="1.5" className="bg-neutral-900 text-white">150% (+Boost)</option>
          <option value="2.0" className="bg-neutral-900 text-white">200% (Ultra)</option>
          <option value="3.0" className="bg-neutral-900 text-white">300% (Max)</option>
        </select>
      </div>

      {/* Frame Snapshot */}
      <button
        onClick={handleCaptureFrame}
        className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
        title="Capturar Frame em Alta Resolução (Snapshot Limpo)"
      >
        {hasCaptured ? (
          <>
            <Check className="w-3 h-3 text-white" />
            <span className="text-white">Capturado!</span>
          </>
        ) : (
          <>
            <Camera className="w-3 h-3 text-zinc-300" />
            <span>Frame</span>
          </>
        )}
      </button>

      {/* WebGPU Neural Transcriber */}
      <button
        onClick={handleTranscribeWebGpu}
        disabled={isTranscribing || !transcriptionAvailable}
        aria-disabled={isTranscribing || !transcriptionAvailable}
        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-all ${
          !transcriptionAvailable
            ? 'bg-neutral-900 text-neutral-500 border-neutral-800 cursor-not-allowed opacity-60'
            : isTranscribing
            ? 'bg-zinc-800 border-white/40 text-white animate-pulse cursor-pointer'
            : transcriptionDone
            ? 'bg-white text-black font-semibold cursor-pointer'
            : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-neutral-800 cursor-pointer'
        }`}
        title={
          !transcriptionAvailable
            ? `Não implementado: transcrição local (Whisper WebGPU) ainda não existe${hasWebGpu ? '' : ' (WebGPU também não detectado neste navegador)'}`
            : transcriptionError || 'Transcrever áudio localmente via WebGPU'
        }
      >
        <Cpu className="w-3 h-3 text-zinc-300" />
        <span>{!transcriptionAvailable ? 'Transcrever (não implementado)' : isTranscribing ? 'Transcrevendo...' : transcriptionDone ? 'Transcrito!' : transcriptionError ? 'Falha na transcrição' : 'Transcrever'}</span>
      </button>

      {/* Picture-in-Picture */}
      <button
        onClick={handleTogglePiP}
        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
        title="Destacar em Janela PiP Flutuante"
      >
        <Maximize2 className="w-3 h-3 text-zinc-300" />
        <span className="hidden sm:inline">PiP</span>
      </button>

      {/* Caption Extractor if tracks available */}
      {subtitlesAvailable.length > 0 && (
        <button
          onClick={handleExtractCaptions}
          className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          title="Exportar Transcrição / Legenda (WebVTT/SRT)"
        >
          <FileText className="w-3 h-3 text-zinc-300" />
          <span>Legendas ({subtitlesAvailable.length})</span>
        </button>
      )}
    </div>
  );
};
