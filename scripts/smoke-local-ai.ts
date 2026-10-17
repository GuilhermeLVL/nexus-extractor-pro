/**
 * Smoke test da IA de ponta a ponta nas rotas reais do servidor (sem chave Gemini).
 * Uso: `npm run smoke:ai`. Usa a configuracao do .env.local (roteamento automatico do mais
 * barato ao mais caro; AI_PROVIDER fixa um provedor). Com provedor em nuvem, a imagem de teste
 * sai da maquina. Com chaves Langfuse, os traces vao para o ambiente "smoke".
 *
 * Gera uma imagem PNG conhecida (quadrado vermelho sobre fundo branco) para que a
 * resposta do modelo seja verificavel, e confere: saude, resumo em texto e analise de
 * imagem com saida estruturada (JSON Schema).
 */
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** PNG RGB 256x256: fundo branco com um quadrado vermelho central. */
export function redSquarePng(size = 256): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      const inside = x > size * 0.25 && x < size * 0.75 && y > size * 0.25 && y < size * 0.75;
      row.set(inside ? [220, 20, 30] : [255, 255, 255], 1 + x * 3);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  // Respeita o .env.local (AI_PROVIDER/GROQ_API_KEY); sem configuracao, testa o Ollama local.
  const dotenv = await import('dotenv');
  dotenv.config({ path: ['.env.local', '.env'], quiet: true } as any);
  process.env.NEXUS_NO_AUTOSTART = '1';
  const { createApp } = await import('../server');
  const { startLlmTelemetry, stopLlmTelemetry } = await import('../src/services/llm/instrumentation');
  const telemetry = startLlmTelemetry(process.env, 'smoke');
  const app = createApp();
  const listener = app.listen(0, '127.0.0.1');
  await new Promise<void>((r) => listener.once('listening', () => r()));
  const base = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`;
  const results: Array<[string, boolean, string]> = [];
  const call = async (route: string, body?: unknown) => {
    const t0 = Date.now();
    const res = await fetch(base + route, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    return { status: res.status, json: (await res.json()) as any, ms: Date.now() - t0 };
  };

  try {
    const health = await call('/api/health');
    const h = health.json;
    results.push(['health: rota de modelos configurada', h.aiEnabled === true, `texto ${h.routes?.text?.map((m: any) => m.id).join(' > ')} | visao ${h.routes?.vision?.map((m: any) => m.id).join(' > ')} | ${h.observability}`]);

    const summary = await call('/api/ai/summarize', {
      text: 'O Nexus Extractor Pro captura imagens, videos e SVGs de paginas web, gera um dossie de proveniencia com evidencias reais e roda modelos de IA localmente para nao enviar dados a terceiros.',
      level: 'one-sentence',
    });
    results.push(['resumo em texto', summary.status === 200 && summary.json.summary.length > 10, `${summary.json.model} ${summary.ms} ms, US$ ${summary.json.costUsd}: ${String(summary.json.summary || summary.json.reason).slice(0, 140)}`]);
    const again = await call('/api/ai/summarize', {
      text: 'O Nexus Extractor Pro captura imagens, videos e SVGs de paginas web, gera um dossie de proveniencia com evidencias reais e roda modelos de IA localmente para nao enviar dados a terceiros.',
      level: 'one-sentence',
    });
    results.push(['cache: mesma pergunta nao gasta tokens', again.json.cached === true, `${again.ms} ms`]);

    const dataUrl = `data:image/png;base64,${redSquarePng().toString('base64')}`;
    const analyze = await call('/api/ai-analyze', { imageUrl: dataUrl, title: 'teste' });
    const a = analyze.json;
    const shapeOk = analyze.status === 200 && Array.isArray(a.tags) && typeof a.caption === 'string' && a.imageToPrompt && typeof a.imageToPrompt.flux === 'string';
    results.push(['analise de imagem com schema Zod', shapeOk, `${a.source || a.reason} ${analyze.ms} ms, US$ ${a.costUsd}`]);
    const text = JSON.stringify(a).toLowerCase();
    results.push(['modelo viu o conteudo (vermelho/quadrado)', /red|vermelh/.test(text) && /square|quadrad/.test(text), `caption="${a.caption}" tags=${JSON.stringify(a.tags)}`]);
  } finally {
    listener.closeAllConnections?.();
    listener.close();
    await stopLlmTelemetry();
  }
  console.log(`  observabilidade: ${telemetry.enabled ? 'traces enviados ao Langfuse (ambiente "smoke")' : 'desligada (sem chaves Langfuse)'}`);

  for (const [name, ok, detail] of results) console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name} — ${detail}`);
  const failedCount = results.filter((r) => !r[1]).length;
  console.log(`RESULTADO: ${results.length - failedCount} passaram, ${failedCount} falharam`);
  process.exit(failedCount ? 1 : 0);
}

if (process.argv[1]?.includes("smoke-local-ai")) main();
