/**
 * Origem da pagina que embute o dock (content.js). Usada como targetOrigin do postMessage
 * para nao entregar mensagens a qualquer janela ("*"). No Chrome, location.ancestorOrigins
 * informa a origem do documento pai; fora de iframe cai para a propria origem.
 */
export function hostTargetOrigin(): string {
  try {
    const ancestors = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
    if (ancestors && ancestors.length > 0 && ancestors[0] && ancestors[0] !== 'null') {
      return ancestors[0];
    }
    if (document.referrer) {
      return new URL(document.referrer).origin;
    }
  } catch {
    // ignora e usa a propria origem
  }
  return window.location.origin;
}

/** Envia mensagem ao content.js da pagina que embute o dock; nao faz nada fora de iframe. */
export function postToHostPage(message: unknown): void {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, hostTargetOrigin());
    }
  } catch {
    // Ignored if not inside iframe
  }
}
