/**
 * Resolve a URL base do servidor Nexus (server.ts).
 *
 * Dentro da extensao (chrome-extension://) caminhos relativos apontam para o
 * proprio pacote da extensao, nao para o servidor. Nesse caso usamos o host
 * local explicito. Na landing page / web app o servidor Express serve a SPA,
 * entao caminhos relativos funcionam.
 */

export const LOCAL_SERVER_ORIGIN = 'http://localhost:3008';

export function getApiBase(locationLike?: { protocol?: string; origin?: string }): string {
  const loc = locationLike ?? (typeof window !== 'undefined' ? window.location : undefined);
  if (!loc) return LOCAL_SERVER_ORIGIN;
  const protocol = loc.protocol || '';
  const origin = loc.origin || '';
  if (protocol === 'chrome-extension:' || origin.startsWith('chrome-extension://')) {
    return LOCAL_SERVER_ORIGIN;
  }
  return '';
}

export function apiUrl(path: string, locationLike?: { protocol?: string; origin?: string }): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBase(locationLike)}${normalized}`;
}

/**
 * Erro padronizado para respostas nao-OK do servidor, preservando o codigo
 * (ex.: AI_UNAVAILABLE) para que a UI mostre o motivo real.
 */
export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function readApiError(res: Response): Promise<ApiError> {
  let code: string | undefined;
  let reason = `HTTP ${res.status}`;
  try {
    const body = await res.json();
    code = body?.code;
    reason = body?.reason || body?.error || reason;
  } catch {
    // corpo nao-JSON
  }
  return new ApiError(reason, res.status, code);
}
