/**
 * Provider do promptfoo que exercita as ROTAS REAIS do servidor Nexus (nao o modelo cru):
 * o que se avalia e o produto inteiro — roteamento, prompt versionado, schema Zod,
 * validacao, fallback. Cada caso define `route` e `body` em vars; `image: <arquivo>` vira
 * data URL a partir de evals/fixtures.
 */
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.NEXUS_EVAL_BASE_URL || 'http://127.0.0.1:3099';

export default class NexusProvider {
  id() {
    return 'nexus-server';
  }

  async callApi(_prompt, context) {
    const vars = context?.vars || {};
    const body = typeof vars.body === 'string' ? JSON.parse(vars.body) : { ...(vars.body || {}) };
    if (vars.image) {
      const file = path.resolve('evals/fixtures', vars.image);
      body.imageUrl = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
    }
    const started = Date.now();
    const res = await fetch(BASE + vars.route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    const latencyMs = Date.now() - started;
    if (!res.ok) return { error: `HTTP ${res.status}: ${json.reason || JSON.stringify(json).slice(0, 300)}` };
    const pick = vars.pick;
    const output = pick ? (typeof json[pick] === 'string' ? json[pick] : JSON.stringify(json[pick])) : JSON.stringify(json);
    return {
      output,
      latencyMs,
      cost: typeof json.costUsd === 'number' ? json.costUsd : undefined,
      metadata: { model: json.model || json.source || json.aiModel, cached: json.cached, full: json },
    };
  }
}
