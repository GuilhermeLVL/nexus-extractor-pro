/**
 * Protecao contra SSRF para rotas do servidor que buscam URLs recebidas do cliente
 * (/api/proxy-media, /api/dossier/track, download de imagem para IA).
 *
 * Bloqueia esquemas diferentes de http(s), nomes locais e enderecos privados, loopback,
 * link-local (inclui 169.254.169.254) e multicast, validando cada redirecionamento.
 *
 * A janela de DNS rebinding (resolver, validar, e so depois conectar — permitindo que uma
 * segunda resolucao no momento do connect devolva um IP privado diferente do validado) e
 * fechada conectando exatamente ao endereco ja validado: `createGuardedFetch` usa um
 * `undici.Agent` com `connect` customizado (`buildConnector`) que troca o hostname pelo IP
 * validado no handshake TCP/TLS, mantendo `servername`/Host original para SNI e validacao de
 * certificado. Sem isso, o `fetch` nativo resolveria o hostname de novo por conta propria.
 *
 * Usa o `fetch`/`Agent` do pacote `undici` standalone como default (nao o `fetch` global do
 * Node): o `dispatcher` passado em `RequestInit` precisa vir da MESMA instancia de undici que
 * vai process-lo. `Agent` do pacote `undici` passado para o `fetch` global do Node (que usa a
 * copia interna do undici empacotada no proprio Node) falha com
 * `InvalidArgumentError: invalid onRequestStart method` — sao instancias/protocolos internos
 * incompativeis mesmo com a mesma versao major.
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import { Agent, buildConnector, fetch as undiciFetch, type Dispatcher } from 'undici';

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

export interface ValidatedUrl {
  url: URL;
  /** Endereco IP ja validado (nao privado) para o qual a conexao deve ser pinada. */
  address: string;
}

export async function assertPublicHttpUrl(raw: string, lookup: HostLookup = defaultLookup): Promise<ValidatedUrl> {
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
  return { url, address: addresses[0] };
}

/**
 * Dispatcher de uso unico que conecta direto ao `address` ja validado, em vez de deixar o
 * `fetch` resolver o hostname de novo (o que reabriria a janela de DNS rebinding). `servername`
 * continua sendo o hostname original, para SNI/validacao de certificado TLS corretos; o header
 * Host tambem continua correto (undici deriva do `origin` da requisicao, nao do connector).
 * Sem `keepAlive`, o socket fecha ao fim da unica requisicao — nao ha pool para vazar entre
 * chamadas, cada `createGuardedFetch` cria um dispatcher novo por hop.
 */
/** Pura, testavel sem abrir socket: troca o hostname pelo IP pinado, preserva servername. */
export function pinnedConnectOptions(
  options: buildConnector.Options,
  hostname: string,
  address: string
): buildConnector.Options {
  return { ...options, hostname: address, servername: options.servername || hostname };
}

function pinnedDispatcher(hostname: string, address: string): Dispatcher {
  const connect = buildConnector({});
  return new Agent({
    keepAliveTimeout: 1,
    keepAliveMaxTimeout: 1,
    connect: (options, callback) => connect(pinnedConnectOptions(options, hostname, address), callback),
  });
}

/** fetch que valida o destino inicial e cada redirecionamento antes de seguir, pinando a conexao no IP validado. */
export function createGuardedFetch(
  baseFetch: typeof fetch = undiciFetch as unknown as typeof fetch,
  lookup: HostLookup = defaultLookup,
  maxRedirects = 5
): typeof fetch {
  return (async (input: any, init: RequestInit = {}) => {
    let current: string = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const { url, address } = await assertPublicHttpUrl(current, lookup);
      const requestInit: RequestInit & { dispatcher?: Dispatcher } = {
        ...init,
        redirect: 'manual',
        dispatcher: pinnedDispatcher(url.hostname, address),
      };
      const response = await baseFetch(current, requestInit);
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
