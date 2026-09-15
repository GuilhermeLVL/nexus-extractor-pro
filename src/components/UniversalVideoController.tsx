import React, { useState, useEffect, useRef } from 'react';
import { Volume2, FastForward, Rewind, Camera, Check, Maximize2, Zap, FileText, Cpu, Repeat } from 'lucide-react';
import { webGpuEngine } from '../services/webGpuEngine';
// Regras compartilhadas com o HUD da pagina (fonte unica, testada em tests/video-controls.test.ts)
import '../../extension/videoControls.js';

interface VideoRules {
  DEFAULT_FPS: number;
  stepTime: (current: number, frames: number, fps: number, duration: number) => number;
  canBoostAudio: (src: string, pageOrigin: string, crossOriginAttr: string | null) => { ok: boolean; reason?: string };
  nextLoopTime: (current: number, a: number | null, b: number | null) => number | null;
  fpsFromSamples: (
    first: { presentedFrames: number; mediaTime: number },
    last: { presentedFrames: number; mediaTime: number }
  ) => number | null;
}
const rules = (globalThis as unknown as { NexusVideoControls: VideoRules }).NexusVideoControls;

interface UniversalVideoControllerProps {
  videoElement: HTMLVideoElement | null;
  onSnapshotTaken?: (blob: Blob, dataUrl: string) => void;
  className?: string;
  compact?: boolean;
}

type FrameMeta = { presentedFrames: number; mediaTime: number };
type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: FrameMeta) => void) => number;
};

const formatTime = (t: number | null) => (t === null ? '--' : `${t.toFixed(2)}s`);

export const UniversalVideoController: React.FC<UniversalVideoControllerProps> = ({
  videoElement,
  onSnapshotTaken,
  className = '',
}) => {
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [audioBoost, setAudioBoost] = useState<number>(1.0); // 1.0x up to 3.0x (300%)
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [hasCaptured, setHasCaptured] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [measuredFps, setMeasuredFps] = useState<number | null>(null);
  const [subtitlesAvailable, setSubtitlesAvailable] = useState<string[]>([]);
  const [hasWebGpu, setHasWebGpu] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  const boostCheck = videoElement
    ? rules.canBoostAudio(videoElement.currentSrc || videoElement.src || '', window.location.origin, videoElement.getAttribute('crossorigin'))
    : { ok: false, reason: 'Nenhum video carregado' };

  useEffect(() => {
    if (!videoElement) return;
    setPlaybackSpeed(videoElement.playbackRate || 1.0);
    setMeasuredFps(null);
    setLoopA(null);
    setLoopB(null);

    if (videoElement.textTracks && videoElement.textTracks.length > 0) {
      const trackList: string[] = [];
      for (let i = 0; i < videoElement.textTracks.length; i++) {
        const t = videoElement.textTracks[i];
        trackList.push(t.label || t.language || `Faixa ${i + 1}`);
      }
      setSubtitlesAvailable(trackList);
    }

    // fps medido pelo navegador quando disponivel (antes: 30 fixo)
    const vid = videoElement as VideoWithFrameCallback;
    let cancelled = false;
    if (typeof vid.requestVideoFrameCallback === 'function') {
      let first: FrameMeta | null = null;
      const onFrame = (_now: number, meta: FrameMeta) => {
        if (cancelled) return;
        if (!first) {
          first = meta;
        } else if (meta.presentedFrames - first.presentedFrames >= 10) {
          const fps = rules.fpsFromSamples(first, meta);
          if (fps) {
            setMeasuredFps(fps);
            return;
          }
          first = meta;
        }
        vid.requestVideoFrameCallback!(onFrame);
      };
      vid.requestVideoFrameCallback(onFrame);
    }

    return () => {
      cancelled = true;
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        try {
          audioCtxRef.current.close();
        } catch {}
      }
      audioCtxRef.current = null;
      gainNodeRef.current = null;
    };
  }, [videoElement]);

  // Loop A-B aplicado de verdade (antes o estado existia sem interface nem efeito)
  useEffect(() => {
    if (!videoElement || loopA === null || loopB === null) return;
    const onTimeUpdate = () => {
      const target = rules.nextLoopTime(videoElement.currentTime, loopA, loopB);
      if (target !== null) videoElement.currentTime = target;
    };
    videoElement.addEventListener('timeupdate', onTimeUpdate);
    return () => videoElement.removeEventListener('timeupdate', onTimeUpdate);
  }, [videoElement, loopA, loopB]);

  const handleBoostChange = (newGain: number) => {
    if (!videoElement) return;
    if (!boostCheck.ok) {
      setStatusMessage(boostCheck.reason || 'Boost indisponivel');
      return;
    }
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
      }
      if (audioCtxRef.current.state === 'suspended') audioCtxRef.current.resume();
      if (gainNodeRef.current) gainNodeRef.current.gain.value = newGain;
    } catch (err: any) {
      setStatusMessage(`Boost indisponivel: ${err?.message || err}`);
    }
  };

  const handleStepFrame = (frames: number) => {
    if (!videoElement) return;
    videoElement.pause();
    const fps = measuredFps || rules.DEFAULT_FPS;
    videoElement.currentTime = rules.stepTime(videoElement.currentTime, frames, fps, videoElement.duration);
  };

  const handleCycleSpeed = () => {
    if (!videoElement) return;
    const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0];
    const currIdx = speeds.indexOf(playbackSpeed);
    const nextSpeed = speeds[(currIdx + 1) % speeds.length];
    videoElement.playbackRate = nextSpeed;
    setPlaybackSpeed(nextSpeed);
  };

  // Quadro na resolucao nativa; motivo explicito quando o navegador bloqueia (antes: 1920x1080 inventado)
  const handleCaptureFrame = () => {
    if (!videoElement) return;
    if (!videoElement.videoWidth || !videoElement.videoHeight || videoElement.readyState < 2) {
      setStatusMessage('O video ainda nao tem quadro carregado.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          setStatusMessage('Falha ao gerar a imagem do quadro.');
          return;
        }
        const url = URL.createObjectURL(blob);
        if (onSnapshotTaken) {
          onSnapshotTaken(blob, url);
        } else {
          const a = document.createElement('a');
          a.href = url;
          a.download = `nexus_frame_${canvas.width}x${canvas.height}_${Math.floor(videoElement.currentTime * 1000)}ms.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        setStatusMessage(`Quadro ${canvas.width}x${canvas.height} capturado`);
        setHasCaptured(true);
        setTimeout(() => setHasCaptured(false), 2500);
      }, 'image/png');
    } catch {
      setStatusMessage('Captura bloqueada pelo site (video de outra origem sem CORS).');
    }
  };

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
      const url = URL.createObjectURL(new Blob([gatheredText], { type: 'text/plain;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `video_legendas_${Date.now()}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      setStatusMessage('Nenhuma legenda carregada nas trilhas do video.');
    }
  };

  const handleTogglePiP = async () => {
    if (!videoElement) return;
    try {
      if (document.pictureInPictureElement === videoElement) await document.exitPictureInPicture();
      else await videoElement.requestPictureInPicture();
    } catch (err: any) {
      setStatusMessage(`PiP indisponivel: ${err?.message || err}`);
    }
  };

  useEffect(() => {
    webGpuEngine.checkSupport().then(setHasWebGpu).catch(() => setHasWebGpu(false));
  }, []);

  // Atalhos com o foco no controlador (as dicas prometiam e nao existiam)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLSelectElement) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handleStepFrame(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleStepFrame(1);
    }
  };

  const loopActive = loopA !== null && loopB !== null && loopB > loopA;

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-neutral-950/90 border border-neutral-800 shadow-2xl text-xs backdrop-blur-md ${className}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="Controles do vídeo (← e → avançam quadro a quadro)"
      data-testid="video-controller"
    >
      <div className="flex items-center bg-neutral-900 rounded-lg p-0.5 border border-neutral-800">
        <button
          onClick={() => handleStepFrame(-1)}
          className="px-2 py-1 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded text-[11px] font-mono font-semibold flex items-center gap-1"
          title={`Recuar 1 quadro (←) · ${measuredFps ? `${measuredFps} fps medidos` : '30 fps (não medido)'}`}
          aria-label="Recuar 1 quadro"
        >
          <Rewind className="w-3 h-3" />
          <span>-1f</span>
        </button>
        <div className="w-[1px] h-3 bg-neutral-800" />
        <button
          onClick={() => handleStepFrame(1)}
          className="px-2 py-1 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded text-[11px] font-mono font-semibold flex items-center gap-1"
          title={`Avançar 1 quadro (→) · ${measuredFps ? `${measuredFps} fps medidos` : '30 fps (não medido)'}`}
          aria-label="Avançar 1 quadro"
        >
          <span>+1f</span>
          <FastForward className="w-3 h-3" />
        </button>
      </div>

      <button
        onClick={handleCycleSpeed}
        className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-mono font-bold flex items-center gap-1"
        title="Alternar velocidade de reprodução"
        aria-label={`Velocidade ${playbackSpeed}x`}
      >
        <Zap className="w-3 h-3 text-zinc-300" />
        <span>{playbackSpeed}x</span>
      </button>

      <div
        className={`flex items-center gap-1 bg-neutral-900 rounded-lg px-2 py-1 border border-neutral-800 ${boostCheck.ok ? '' : 'opacity-50'}`}
        title={boostCheck.ok ? 'Aumentar volume via Web Audio (até 300%)' : boostCheck.reason}
      >
        <Volume2 className={`w-3.5 h-3.5 ${audioBoost > 1 ? 'text-white' : 'text-neutral-400'}`} />
        <select
          value={audioBoost}
          disabled={!boostCheck.ok}
          onChange={(e) => handleBoostChange(parseFloat(e.target.value))}
          className="bg-transparent text-neutral-200 text-[11px] font-mono font-semibold outline-none cursor-pointer disabled:cursor-not-allowed"
          aria-label={boostCheck.ok ? 'Volume do áudio' : `Volume indisponível: ${boostCheck.reason}`}
        >
          <option value="1" className="bg-neutral-900 text-white">100%</option>
          <option value="1.5" className="bg-neutral-900 text-white">150%</option>
          <option value="2" className="bg-neutral-900 text-white">200%</option>
          <option value="3" className="bg-neutral-900 text-white">300%</option>
        </select>
      </div>

      <button
        onClick={handleCaptureFrame}
        className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-semibold flex items-center gap-1"
        title="Capturar quadro na resolução nativa"
        aria-label="Capturar quadro na resolução nativa"
      >
        {hasCaptured ? <Check className="w-3 h-3 text-white" /> : <Camera className="w-3 h-3 text-zinc-300" />}
        <span>{hasCaptured ? 'Capturado' : 'Frame'}</span>
      </button>

      <div className="flex items-center gap-0.5 bg-neutral-900 rounded-lg p-0.5 border border-neutral-800" role="group" aria-label="Loop A-B">
        <Repeat className={`w-3 h-3 mx-1 ${loopActive ? 'text-white' : 'text-neutral-500'}`} aria-hidden="true" />
        <button
          onClick={() => videoElement && setLoopA(videoElement.currentTime)}
          className="px-1.5 py-1 rounded text-[11px] font-mono text-neutral-300 hover:bg-neutral-800 hover:text-white"
          title={`Marcar início do loop (A = ${formatTime(loopA)})`}
          aria-label={`Marcar ponto A, atual ${formatTime(loopA)}`}
        >
          A
        </button>
        <button
          onClick={() => videoElement && setLoopB(videoElement.currentTime)}
          className="px-1.5 py-1 rounded text-[11px] font-mono text-neutral-300 hover:bg-neutral-800 hover:text-white"
          title={`Marcar fim do loop (B = ${formatTime(loopB)})`}
          aria-label={`Marcar ponto B, atual ${formatTime(loopB)}`}
        >
          B
        </button>
        {(loopA !== null || loopB !== null) && (
          <button
            onClick={() => {
              setLoopA(null);
              setLoopB(null);
            }}
            className="px-1.5 py-1 rounded text-[10px] text-neutral-400 hover:bg-neutral-800 hover:text-white"
            aria-label="Limpar loop A-B"
          >
            limpar
          </button>
        )}
      </div>

      <button
        disabled
        aria-disabled
        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 bg-neutral-900 text-neutral-500 border-neutral-800 cursor-not-allowed opacity-60"
        title={`Não implementado: transcrição local (Whisper WebGPU) está fora do escopo atual${hasWebGpu ? '' : ' (WebGPU também não detectado)'}`}
      >
        <Cpu className="w-3 h-3 text-zinc-500" />
        <span>Transcrever (não implementado)</span>
      </button>

      <button
        onClick={handleTogglePiP}
        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 text-[11px] font-semibold flex items-center gap-1"
        title="Picture-in-Picture"
        aria-label="Abrir em Picture-in-Picture"
      >
        <Maximize2 className="w-3 h-3 text-zinc-300" />
        <span className="hidden sm:inline">PiP</span>
      </button>

      {subtitlesAvailable.length > 0 && (
        <button
          onClick={handleExtractCaptions}
          className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-semibold flex items-center gap-1"
          title="Exportar legendas carregadas"
          aria-label={`Exportar legendas (${subtitlesAvailable.length} trilhas)`}
        >
          <FileText className="w-3 h-3 text-zinc-300" />
          <span>Legendas ({subtitlesAvailable.length})</span>
        </button>
      )}

      {statusMessage && (
        <span className="text-[10px] text-neutral-400" role="status" aria-live="polite" data-testid="video-controller-status">
          {statusMessage}
        </span>
      )}
    </div>
  );
};
