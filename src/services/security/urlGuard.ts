/**
 * Protecao contra SSRF para rotas do servidor que buscam URLs recebidas do cliente
 * (/api/proxy-media, /api/dossier/track, download de imagem para IA).
 *
 * Bloqueia esquemas diferentes de http(s), nomes locais e enderecos privados, loopback,
 * link-local (inclui 169.254.169.254) e multicast, validando cada redirecionamento.
 * Limite conhecido: a resolucao DNS e feita antes da conexao (janela de DNS rebinding).
 */
import dns from 'node:dns/promises';
import net from 'node:net';

export class UnsafeUrlError extends Error {
  readonly code = 'UNSAFE_URL';
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

export type HostLookup = (hostname: string) => Promise<string[]>;

const defaultLookup: HostLookup = async (hostname) =>
  (await dns.lookup(hostname, { all: true })).map((r) => r.address);

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === '::1' || v === '::') return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
  }
  return true;
}

export async function assertPublicHttpUrl(raw: string, lookup: HostLookup = defaultLookup): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError('URL invalida');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError(`Esquema nao permitido (${url.protocol})`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(localhost|local|internal|lan|home)$/.test(host)) {
    throw new UnsafeUrlError(`Destino local bloqueado (${host || 'vazio'})`);
  }

  let addresses: string[];
  if (net.isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await lookup(host);
    } catch {
      throw new UnsafeUrlError(`Nao foi possivel resolver ${host}`);
    }
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new UnsafeUrlError(`Destino em rede privada ou local bloqueado (${host})`);
  }
  return url;
}

/** fetch que valida o destino inicial e cada redirecionamento antes de seguir. */
export function createGuardedFetch(
  baseFetch: typeof fetch = fetch,
  lookup: HostLookup = defaultLookup,
  maxRedirects = 5
): typeof fetch {
  return (async (input: any, init: RequestInit = {}) => {
    let current: string = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      await assertPublicHttpUrl(current, lookup);
      const response = await baseFetch(current, { ...init, redirect: 'manual' });
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        current = new URL(location, current).href;
        continue;
      }
      return response;
    }
    throw new UnsafeUrlError('Redirecionamentos demais');
  }) as typeof fetch;
}
