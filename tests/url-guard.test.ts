/**
 * Protecao SSRF das rotas que buscam URLs do cliente (audit/reports/17 §7).
 */
import { isPrivateAddress, assertPublicHttpUrl, createGuardedFetch, UnsafeUrlError } from '../src/services/security/urlGuard';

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

async function rejects(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return '';
  } catch (err: any) {
    return err instanceof UnsafeUrlError ? err.message : `outro erro: ${err?.message}`;
  }
}

const lookupTo = (ip: string) => async () => [ip];

async function run() {
  console.log('\n[url-guard] Enderecos');
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.0.10', '169.254.169.254', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '100.64.0.1']) {
    check(`${ip} e privado/local`, isPrivateAddress(ip));
  }
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) {
    check(`${ip} e publico`, !isPrivateAddress(ip));
  }

  console.log('\n[url-guard] URLs');
  check('file:// bloqueado', (await rejects(() => assertPublicHttpUrl('file:///etc/passwd', lookupTo('93.184.216.34')))) !== '');
  check('localhost bloqueado', (await rejects(() => assertPublicHttpUrl('http://localhost:3008/api/health', lookupTo('127.0.0.1')))) !== '');
  check('IP de metadados de nuvem bloqueado', (await rejects(() => assertPublicHttpUrl('http://169.254.169.254/latest/meta-data', lookupTo('169.254.169.254')))) !== '');
  check('host publico que resolve para IP privado bloqueado', (await rejects(() => assertPublicHttpUrl('https://intranet.example.com/', lookupTo('10.0.0.5')))) !== '');
  check('host publico aceito', (await rejects(() => assertPublicHttpUrl('https://example.com/a.jpg', lookupTo('93.184.216.34')))) === '');

  console.log('\n[url-guard] Redirecionamentos');
  const calls: string[] = [];
  const redirectingFetch = (async (url: string) => {
    calls.push(url);
    if (url.startsWith('https://example.com/')) {
      return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } });
    }
    return new Response('segredo', { status: 200 });
  }) as unknown as typeof fetch;
  const lookupByHost = async (host: string) => (host === 'example.com' ? ['93.184.216.34'] : ['169.254.169.254']);
  const guarded = createGuardedFetch(redirectingFetch, lookupByHost);
  const redirectError = await rejects(() => guarded('https://example.com/img.jpg'));
  check('redirecionamento para rede interna bloqueado', redirectError !== '', redirectError);
  check('destino interno nunca foi requisitado', calls.length === 1 && calls[0] === 'https://example.com/img.jpg', JSON.stringify(calls));

  const okFetch = (async () => new Response('ok', { status: 200 })) as unknown as typeof fetch;
  const okResponse = await createGuardedFetch(okFetch, lookupTo('93.184.216.34'))('https://example.com/ok.jpg');
  check('destino publico retorna a resposta', okResponse.status === 200);

  console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
