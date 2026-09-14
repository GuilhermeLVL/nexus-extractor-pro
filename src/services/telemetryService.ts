import { TelemetryMetric } from '../types';

class TelemetryService {
  private metrics: TelemetryMetric[] = [];
  private readonly storageKey = 'nexus_llmops_metrics';
  private langfusePublicKey: string = '';
  private langfuseHost: string = 'https://cloud.langfuse.com';

  constructor() {
    this.loadFromStorage();
    if (typeof window !== 'undefined') {
      this.langfusePublicKey = localStorage.getItem('nexus_langfuse_public_key') || '';
      this.langfuseHost = localStorage.getItem('nexus_langfuse_host') || 'https://cloud.langfuse.com';
    }
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        this.metrics = JSON.parse(stored);
      }
    } catch {
      this.metrics = [];
    }
  }

  private saveToStorage() {
    if (typeof window === 'undefined') return;
    try {
      // Manter as últimas 150 métricas no cache local
      const slice = this.metrics.slice(-150);
      localStorage.setItem(this.storageKey, JSON.stringify(slice));
    } catch {}
  }

  /**
   * Registra um evento de telemetria de inferência ou scraping
   */
  public record(metric: Omit<TelemetryMetric, 'id' | 'timestamp'>): TelemetryMetric {
    const entry: TelemetryMetric = {
      ...metric,
      id: `tel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
    };

    this.metrics.push(entry);
    this.saveToStorage();

    // Se houver chave pública do Langfuse, pode enviar evento assíncrono
    if (this.langfusePublicKey) {
      this.sendToLangfuse(entry).catch(() => {});
    }

    return entry;
  }

  /**
   * Avaliação de qualidade pelo usuário (positivo ou negativo)
   */
  public recordFeedback(metricId: string, feedback: 'positive' | 'negative') {
    const item = this.metrics.find(m => m.id === metricId);
    if (item) {
      item.feedback = feedback;
      this.saveToStorage();
    }
  }

  /**
   * Retorna estatísticas consolidadas (latências p50, p95, consumo estimado de tokens e taxa de erro)
   */
  public getStats() {
    if (this.metrics.length === 0) {
      return {
        totalCalls: 0,
        successRate: 100,
        latencyP50: 0,
        latencyP95: 0,
        avgLatency: 0,
        totalTokens: 0,
        positiveFeedbackRate: 100,
      };
    }

    const latencies = this.metrics.map(m => m.latencyMs).sort((a, b) => a - b);
    const p50Idx = Math.floor(latencies.length * 0.5);
    const p95Idx = Math.floor(latencies.length * 0.95);

    const successful = this.metrics.filter(m => m.success).length;
    const totalTokens = this.metrics.reduce((acc, m) => acc + (m.tokensInput || 0) + (m.tokensOutput || 0), 0);
    const feedbackItems = this.metrics.filter(m => m.feedback);
    const positiveFeedbacks = feedbackItems.filter(m => m.feedback === 'positive').length;

    return {
      totalCalls: this.metrics.length,
      successRate: Math.round((successful / this.metrics.length) * 100),
      latencyP50: latencies[p50Idx] || 0,
      latencyP95: latencies[p95Idx] || latencies[latencies.length - 1] || 0,
      avgLatency: Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length),
      totalTokens,
      positiveFeedbackRate: feedbackItems.length > 0 ? Math.round((positiveFeedbacks / feedbackItems.length) * 100) : 100,
      recentMetrics: this.metrics.slice(-10),
    };
  }

  /**
   * Envio assíncrono para o endpoint do Langfuse
   */
  private async sendToLangfuse(metric: TelemetryMetric) {
    if (!this.langfusePublicKey) return;
    try {
      await fetch(`${this.langfuseHost}/api/public/ingestion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Langfuse-Public-Key': this.langfusePublicKey,
        },
        body: JSON.stringify({
          batch: [
            {
              id: metric.id,
              type: 'trace-create',
              body: {
                name: metric.endpoint,
                timestamp: new Date(metric.timestamp).toISOString(),
                metadata: {
                  latencyMs: metric.latencyMs,
                  tokensInput: metric.tokensInput,
                  tokensOutput: metric.tokensOutput,
                  success: metric.success,
                  error: metric.error,
                }
              }
            }
          ]
        })
      });
    } catch {}
  }
}

export const telemetry = new TelemetryService();
