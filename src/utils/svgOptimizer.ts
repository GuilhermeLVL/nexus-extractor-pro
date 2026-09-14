/**
 * Otimizador SVG com SVGO real (RF-DEV-01 / CA-03 do SPEC).
 *
 * O SVGO e carregado sob demanda (chunk separado no dock). Se falhar (SVG que o parser do SVGO
 * rejeita), usa o saneador por regex e informa `engine: 'regex-fallback'` com o motivo — o
 * resultado nunca finge ter passado pelo SVGO.
 */

import {
  expandDoctypeEntities,
  ensureRootViewBox,
  sanitizeAndOptimizeSvg,
  svgToReactComponent,
} from './forensicsAndProcessing';

export const SVGO_VERSION = '4.1.0';

export interface SvgOptimizationResult {
  cleanSvg: string;
  reactComponent: string;
  reductionPercentage: number;
  inputBytes: number;
  outputBytes: number;
  engine: 'svgo' | 'regex-fallback';
  engineVersion?: string;
  /** Motivo quando o SVGO nao pode ser usado. */
  error?: string;
}

const byteLength = (s: string) => new TextEncoder().encode(s).length;

export async function optimizeSvg(rawSvg: string): Promise<SvgOptimizationResult> {
  const inputBytes = byteLength(rawSvg);
  const pct = (out: number) => (inputBytes > 0 ? Math.max(0, Math.round(((inputBytes - out) / inputBytes) * 100)) : 0);

  try {
    const { optimize } = await import('svgo/browser');
    const { data } = optimize(expandDoctypeEntities(rawSvg), {
      multipass: true,
      floatPrecision: 3,
      plugins: ['preset-default'],
    });
    const cleanSvg = ensureRootViewBox(data);
    const outputBytes = byteLength(cleanSvg);
    return {
      cleanSvg,
      reactComponent: svgToReactComponent(cleanSvg),
      reductionPercentage: pct(outputBytes),
      inputBytes,
      outputBytes,
      engine: 'svgo',
      engineVersion: SVGO_VERSION,
    };
  } catch (err: any) {
    const fallback = sanitizeAndOptimizeSvg(rawSvg);
    const outputBytes = byteLength(fallback.cleanSvg);
    return {
      ...fallback,
      reductionPercentage: pct(outputBytes),
      inputBytes,
      outputBytes,
      engine: 'regex-fallback',
      error: String(err?.message || err).slice(0, 300),
    };
  }
}
