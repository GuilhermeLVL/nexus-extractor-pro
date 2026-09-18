/**
 * Verificação de proveniência C2PA (Coalition for Content Provenance and Authenticity,
 * c2pa.org) para o dossiê de investigação — relatório 02 §12, item disruptivo 2.
 *
 * Usa `@contentauth/c2pa-web` (Adobe/contentauth, MIT), com o WASM e o worker internos da lib
 * carregados de `extension/assets/` (empacotados por scripts/sync-extension.ts) via
 * `chrome.runtime.getURL`, exatamente como o `workerSrc` documentado pela lib exige em ambientes
 * de CSP estrito que bloqueiam worker via `blob:` — o caso de uma extensão MV3.
 *
 * Complementar, não substituto, à busca reversa e ao hashing perceptual já existentes: ausência
 * de manifesto NÃO prova que uma imagem é falsa, só que não tem proveniência C2PA verificável
 * (limitação documentada pelo próprio C2PA — nunca apresentar "sem manifesto" como "imagem falsa").
 */
import { createC2pa, Reader, type C2pa, type Manifest, type ManifestStore } from '@contentauth/c2pa-web';

let c2paInstance: Promise<C2pa> | null = null;

function getC2pa(): Promise<C2pa> {
  if (!c2paInstance) {
    const chromeRuntime = (globalThis as any).chrome?.runtime;
    if (typeof chromeRuntime?.getURL !== 'function') {
      return Promise.reject(new Error('Verificação C2PA só está disponível dentro da extensão.'));
    }
    c2paInstance = createC2pa({
      wasmSrc: chromeRuntime.getURL('assets/c2pa_bg.wasm'),
      workerSrc: new URL(chromeRuntime.getURL('assets/c2pa_worker.js')),
    });
  }
  return c2paInstance;
}

export interface C2paSummary {
  hasManifest: boolean;
  title?: string;
  claimGenerator?: string;
  format?: string;
  /** Rótulos de ação crus do C2PA (ex.: "c2pa.created", "c2pa.edited", "c2pa.color_adjustments"). */
  actions: string[];
  /** "Trusted" > "Valid" > "Invalid" — ver https://spec.c2pa.org (Validation States). */
  validationState?: string;
  signatureIssuer?: string;
  signedAt?: string;
  error?: string;
}

/** Extrai os rótulos de ação de `c2pa.actions`/`c2pa.actions.v2`, sem inventar dados quando ausentes. */
function extractActionLabels(manifest: Manifest): string[] {
  const assertions = manifest.assertions || [];
  const labels: string[] = [];
  for (const assertion of assertions) {
    if (assertion.label !== 'c2pa.actions' && assertion.label !== 'c2pa.actions.v2') continue;
    const actionsList = (assertion.data as any)?.actions;
    if (!Array.isArray(actionsList)) continue;
    for (const action of actionsList) {
      if (typeof action?.action === 'string') labels.push(action.action);
    }
  }
  return labels;
}

/** Pura (sem I/O): monta o resumo a partir de um manifesto/manifestStore já lidos. Testável sem worker/WASM. */
export function summarizeManifest(manifest: Manifest, manifestStore: ManifestStore): C2paSummary {
  return {
    hasManifest: true,
    title: manifest.title || undefined,
    claimGenerator: manifest.claim_generator || manifest.claim_generator_info?.[0]?.name || undefined,
    format: manifest.format || undefined,
    actions: extractActionLabels(manifest),
    validationState: (manifestStore as any).validation_state || undefined,
    signatureIssuer: manifest.signature_info?.issuer || undefined,
    signedAt: manifest.signature_info?.time || undefined,
  };
}

function friendlyError(err: any): string {
  const raw = String(err?.message || err || '');
  if (/fetch|network|Failed to fetch/i.test(raw)) return 'Não foi possível baixar a imagem para verificar a proveniência.';
  // Limitação real e conhecida da versão atual da lib (@contentauth/c2pa-web 0.15.0): o worker
  // interno dela só aceita `workerSrc` com esquema https:, rejeitando chrome-extension:; e o CSP
  // da extensão (script-src sem blob:) bloqueia o worker padrão dela via blob. Sem afrouxar o CSP
  // (decisão de segurança, não tomada aqui) ou uma correção futura da lib, isto não tem solução
  // hoje — ver relatório de implementação para a decisão pendente.
  if (/Worker source URL must use https/.test(raw)) {
    return 'Recurso ainda não disponível nesta extensão: a biblioteca de verificação C2PA não suporta o formato de worker exigido pela política de segurança da extensão (limitação conhecida, não é um erro nesta imagem).';
  }
  return raw || 'Falha ao verificar proveniência C2PA.';
}

/**
 * Verifica se `imageUrl` tem um manifesto C2PA embutido. Nunca lança — falhas viram
 * `{ hasManifest: false, error }`, seguindo a mesma honestidade de erro do resto do dossiê
 * (nunca "Indisponível" silencioso, sempre com o motivo).
 */
export async function verifyC2paManifest(imageUrl: string, fetchImpl: typeof fetch = fetch): Promise<C2paSummary> {
  let reader: Reader | null = null;
  try {
    const response = await fetchImpl(imageUrl);
    if (!response.ok) {
      return { hasManifest: false, actions: [], error: `HTTP ${response.status} ao baixar a imagem` };
    }
    const blob = await response.blob();
    const c2pa = await getC2pa();
    reader = await Reader.fromBlob(c2pa, blob.type, blob);
    if (!reader) {
      return { hasManifest: false, actions: [] };
    }
    const [manifest, manifestStore] = await Promise.all([reader.activeManifest(), reader.manifestStore()]);
    return summarizeManifest(manifest, manifestStore);
  } catch (err: any) {
    return { hasManifest: false, actions: [], error: friendlyError(err) };
  } finally {
    await reader?.free();
  }
}
