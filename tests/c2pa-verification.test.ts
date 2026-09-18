/**
 * Verificação de proveniência C2PA (relatório 02 §12, item disruptivo 2).
 * `summarizeManifest` é pura (sem worker/WASM) e testável diretamente; `verifyC2paManifest` só
 * tem os caminhos de rede/HTTP testados aqui (o caminho real via Reader/WASM exige um navegador
 * de verdade — verificado manualmente via Playwright contra a extensão buildada, não neste arquivo).
 */
import { summarizeManifest, verifyC2paManifest } from '../src/services/dossier/c2paVerification';
import type { Manifest, ManifestStore } from '@contentauth/c2pa-types';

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

async function run() {
  console.log('\n[c2pa-verification] summarizeManifest (formato real confirmado em @contentauth/c2pa-types)');
  const manifest: Manifest = {
    title: 'foto.jpg',
    format: 'image/jpeg',
    claim_generator: 'TestCam/1.0',
    claim_generator_info: [{ name: 'TestCam', version: '1.0' }],
    signature_info: { issuer: 'Test CA', time: '2026-01-01T00:00:00Z' },
    assertions: [
      {
        label: 'c2pa.actions',
        data: { actions: [{ action: 'c2pa.created' }, { action: 'c2pa.color_adjustments' }] },
      },
      { label: 'stds.schema-org.CreativeWork', data: {} },
    ],
  };
  const manifestStore: ManifestStore = { validation_state: 'Trusted' } as ManifestStore;

  const summary = summarizeManifest(manifest, manifestStore);
  check('hasManifest true', summary.hasManifest === true);
  check('title extraido', summary.title === 'foto.jpg');
  check('claim_generator direto tem prioridade sobre claim_generator_info', summary.claimGenerator === 'TestCam/1.0');
  check('format extraido', summary.format === 'image/jpeg');
  check('acoes extraidas de c2pa.actions, ignorando outras assertions', JSON.stringify(summary.actions) === JSON.stringify(['c2pa.created', 'c2pa.color_adjustments']), JSON.stringify(summary.actions));
  check('validationState extraido do manifestStore', summary.validationState === 'Trusted');
  check('emissor da assinatura extraido', summary.signatureIssuer === 'Test CA');
  check('data da assinatura extraida', summary.signedAt === '2026-01-01T00:00:00Z');

  console.log('\n[c2pa-verification] summarizeManifest: fallback para claim_generator_info quando claim_generator ausente');
  const manifestNoDirectGenerator: Manifest = { claim_generator_info: [{ name: 'OutraCam' }] };
  const summary2 = summarizeManifest(manifestNoDirectGenerator, {} as ManifestStore);
  check('usa claim_generator_info[0].name como fallback', summary2.claimGenerator === 'OutraCam');
  check('sem acoes: lista vazia, nao undefined', Array.isArray(summary2.actions) && summary2.actions.length === 0);

  console.log('\n[c2pa-verification] summarizeManifest: manifesto minimo (sem nada preenchido) nao quebra');
  const summaryEmpty = summarizeManifest({}, {} as ManifestStore);
  check('campos ausentes viram undefined, nao string vazia/erro', summaryEmpty.title === undefined && summaryEmpty.claimGenerator === undefined);

  console.log('\n[c2pa-verification] verifyC2paManifest: caminhos de rede (sem worker/WASM real)');
  const http404 = (async () => new Response('not found', { status: 404 })) as unknown as typeof fetch;
  const result404 = await verifyC2paManifest('https://example.com/x.jpg', http404);
  check('HTTP nao-ok vira hasManifest:false com erro explicito', result404.hasManifest === false && /HTTP 404/.test(result404.error || ''), JSON.stringify(result404));

  const networkFail = (async () => {
    throw new TypeError('Failed to fetch');
  }) as unknown as typeof fetch;
  const resultNetworkFail = await verifyC2paManifest('https://example.com/x.jpg', networkFail);
  check(
    'falha de rede vira mensagem amigavel, nao a excecao crua',
    resultNetworkFail.hasManifest === false && /baixar a imagem/i.test(resultNetworkFail.error || ''),
    JSON.stringify(resultNetworkFail)
  );

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
