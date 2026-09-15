/**
 * Spec openspec/changes/unify-overlays: uma instancia por painel sobreposto.
 * 1) Estatico: <NexusUnifiedDossierModal e <UnifiedInspectorSheet so aparecem no OverlayProvider.
 * 2) SSR: o provider renderiza os filhos sem montar paineis fechados.
 * 3) Sem provider: openDossier nao lanca erro e avisa no console.
 */
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { OverlayProvider, useOverlays } from '../src/components/overlays/OverlayProvider';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    console.log(`  [FAIL] ${name} ${detail}`);
  }
}

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : /\.(tsx|ts)$/.test(d.name) ? [p] : [];
  });

console.log('\n[single-overlay-host] Pontos de montagem');
const files = walk(path.resolve('src'));
for (const component of ['NexusUnifiedDossierModal', 'UnifiedInspectorSheet']) {
  const re = new RegExp(`<${component}\\b`, 'g');
  const mounts = files
    .map((f) => ({ file: path.relative(process.cwd(), f).replace(/\\/g, '/'), count: (fs.readFileSync(f, 'utf8').match(re) || []).length }))
    .filter((m) => m.count > 0);
  const onlyProvider = mounts.length === 1 && mounts[0].file === 'src/components/overlays/OverlayProvider.tsx' && mounts[0].count === 1;
  check(`${component} montado uma unica vez, no OverlayProvider`, onlyProvider, JSON.stringify(mounts));
}

console.log('\n[single-overlay-host] Renderizacao');
const html = renderToString(React.createElement(OverlayProvider, null, React.createElement('div', null, 'conteudo-do-app')));
check('provider renderiza os filhos', html.includes('conteudo-do-app'));
check('nenhum painel montado enquanto fechado', !/Busca Reversa|Dossie/.test(html));

const warnings: string[] = [];
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  warnings.push(args.map(String).join(' '));
};
let threw = false as boolean;
let reportedOpen = true as boolean;
const Probe: React.FC = () => {
  const overlays = useOverlays();
  try {
    overlays.openDossier({ item: null, initialTab: 'dossier' });
  } catch {
    threw = true;
  }
  reportedOpen = overlays.isDossierOpen;
  return null;
};
renderToString(React.createElement(Probe));
console.warn = originalWarn;
check('sem provider: openDossier nao lanca erro', !threw);
check('sem provider: aviso no console', warnings.some((w) => w.includes('OverlayProvider')), JSON.stringify(warnings));
check('sem provider: isDossierOpen continua false', reportedOpen === false);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
