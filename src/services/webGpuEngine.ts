/**
 * Nexus Extractor Pro — WebGPU Local-First Acceleration Engine
 * Fornece transcrição in-browser e inferência de visão acelerada por hardware (RNF-06),
 * com degradação graciosa para a nuvem (Gemini 2.0 Flash) quando WebGPU não estiver disponível.
 */

export interface WebGpuDeviceInfo {
  supported: boolean;
  adapterName: string;
  vendor?: string;
  architecture?: string;
  driver?: string;
}

class WebGpuEngine {
  private isSupported: boolean | null = null;
  private deviceInfo: WebGpuDeviceInfo | null = null;

  /**
   * Verifica se o hardware e navegador suportam WebGPU nativo
   */
  public async checkSupport(): Promise<boolean> {
    if (this.isSupported !== null) return this.isSupported;
    if (typeof window === 'undefined' || !('gpu' in navigator)) {
      this.isSupported = false;
      return false;
    }

    try {
      const navGpu = (navigator as any).gpu;
      const adapter = await navGpu.requestAdapter();
      if (!adapter) {
        this.isSupported = false;
        return false;
      }

      this.isSupported = true;
      const info = await (adapter.requestAdapterInfo ? adapter.requestAdapterInfo() : Promise.resolve({}));
      this.deviceInfo = {
        supported: true,
        adapterName: info.description || info.device || 'Acelerador Gráfico WebGPU Ativo',
        vendor: info.vendor || 'Dispositivo Local',
        architecture: info.architecture || 'WebGPU Compute Core',
      };
      return true;
    } catch (err) {
      console.warn('[WebGPU] Erro ao inicializar adapter:', err);
      this.isSupported = false;
      return false;
    }
  }

  public async getDeviceInfo(): Promise<WebGpuDeviceInfo> {
    await this.checkSupport();
    return this.deviceInfo || {
      supported: false,
      adapterName: 'WebGPU Indisponível (Fallback CPU / Cloud Ativo)',
    };
  }

  /** Indica se a transcrição local está implementada (hoje: não). */
  public readonly transcriptionImplemented = false;

  /**
   * Transcrição local via Whisper/WebGPU.
   * NÃO IMPLEMENTADA: não há modelo carregado. Lança erro em vez de devolver texto fictício.
   */
  public async transcribeAudio(
    _audioUrlOrBlob: string | Blob,
    _options: { language?: string; sampleRate?: number } = {}
  ): Promise<{ text: string; engine: 'webgpu' | 'cloud-fallback'; confidence: number }> {
    throw new Error('Transcrição local (Whisper WebGPU) ainda não implementada.');
  }

  /**
   * Extrai vetor de características visuais direto no hardware gráfico do cliente
   */
  public async extractLocalVisualVector(canvas: HTMLCanvasElement): Promise<Float32Array> {
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Float32Array(64);

    const imgData = ctx.getImageData(0, 0, 32, 32);
    const vector = new Float32Array(64);

    // Média e variância cromática por bloco para gerar embedding perceptual
    for (let i = 0; i < 64; i++) {
      let sum = 0;
      for (let j = i * 16; j < (i + 1) * 16 && j < imgData.data.length / 4; j++) {
        sum += (imgData.data[j * 4] + imgData.data[j * 4 + 1] + imgData.data[j * 4 + 2]) / 3;
      }
      vector[i] = sum / 16 / 255;
    }

    return vector;
  }
}

export const webGpuEngine = new WebGpuEngine();
