/**
 * Verificador minimo de boa formacao XML (+ namespaces) para o benchmark CA-03.
 *
 * Nao e um parser XML completo. Cobre: declaracao <?xml?> apenas no inicio, comentarios, CDATA,
 * DOCTYPE (com subconjunto interno e coleta de <!ENTITY>), balanceamento de tags, atributos com aspas,
 * atributos duplicados, "<" em valor de atributo, referencias de entidade (predefinidas, numericas ou
 * declaradas no DOCTYPE), texto fora do elemento raiz, segundo elemento raiz e prefixos de namespace
 * nao declarados (elementos e atributos).
 * Nao cobre: validacao de caracteres proibidos, entidades externas, normalizacao de atributos.
 * Por isso o benchmark cruza este resultado com DOMParser('image/svg+xml') do Chromium quando disponivel.
 */

export interface XmlRoot {
  name: string;
  localName: string;
  namespaceUri: string | null;
  attrs: Record<string, string>;
}

export interface XmlCheck {
  ok: boolean;
  error?: string;
  offset?: number;
  context?: string;
  root?: XmlRoot;
}

const PREDEF = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);
const NAME = /^[A-Za-z_:À-￿][A-Za-z0-9_:.\-·À-￿]*$/;

export function checkXmlWellFormed(s: string): XmlCheck {
  let i = s.charCodeAt(0) === 0xfeff ? 1 : 0;
  const docStart = i;
  const stack: { name: string; ns: Map<string, string> }[] = [];
  const entities = new Set<string>();
  const entityValues = new Map<string, string>();
  const expand = (v: string): string =>
    v.replace(/&([A-Za-z_][\w.\-]*);/g, (full, n) => (entityValues.has(n) ? (entityValues.get(n) as string) : full));
  let root: XmlRoot | undefined;
  let rootDone = false;
  let sawDoctype = false;
  let sawElement = false;

  const fail = (error: string, offset: number): XmlCheck => ({
    ok: false,
    error,
    offset,
    context: s.slice(Math.max(0, offset - 50), offset + 70).replace(/\s+/g, ' '),
  });

  const checkRefs = (text: string): string | null => {
    let k = text.indexOf('&');
    while (k !== -1) {
      const semi = text.indexOf(';', k);
      const ref = semi === -1 ? '' : text.slice(k + 1, semi);
      if (semi === -1 || ref.length > 64) return '"&" nao escapado';
      if (ref.startsWith('#x')) {
        if (!/^#x[0-9A-Fa-f]+$/.test(ref)) return `referencia numerica invalida &${ref};`;
      } else if (ref.startsWith('#')) {
        if (!/^#[0-9]+$/.test(ref)) return `referencia numerica invalida &${ref};`;
      } else if (!NAME.test(ref)) {
        return '"&" nao escapado';
      } else if (!PREDEF.has(ref) && !entities.has(ref)) {
        return `entidade nao declarada &${ref};`;
      }
      k = text.indexOf('&', semi);
    }
    return null;
  };

  const resolve = (prefix: string): string | null => {
    if (prefix === 'xml') return 'http://www.w3.org/XML/1998/namespace';
    if (prefix === 'xmlns') return 'http://www.w3.org/2000/xmlns/';
    for (let d = stack.length - 1; d >= 0; d--) {
      const v = stack[d].ns.get(prefix);
      if (v !== undefined) return v;
    }
    return null;
  };

  const WS = /\s*/y;
  const TAGNAME = /[^\s\/>]+/y;
  const ATTR = /([^\s=\/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;

  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const textEnd = lt === -1 ? s.length : lt;
    if (textEnd > i) {
      const text = s.slice(i, textEnd);
      if (stack.length === 0) {
        if (text.trim()) return fail('texto fora do elemento raiz', i);
      } else {
        const e = checkRefs(text);
        if (e) return fail(e, i);
      }
    }
    if (lt === -1) break;
    i = lt;

    if (s.startsWith('<?', i)) {
      const end = s.indexOf('?>', i + 2);
      if (end === -1) return fail('instrucao de processamento nao terminada', i);
      const target = /^[^\s?]+/.exec(s.slice(i + 2, Math.min(end, i + 40)))?.[0] ?? '';
      if (target.toLowerCase() === 'xml' && i !== docStart) return fail('declaracao <?xml?> fora do inicio do documento', i);
      i = end + 2;
      continue;
    }
    if (s.startsWith('<!--', i)) {
      const end = s.indexOf('-->', i + 4);
      if (end === -1) return fail('comentario nao terminado', i);
      i = end + 3;
      continue;
    }
    if (s.startsWith('<![CDATA[', i)) {
      if (!stack.length) return fail('CDATA fora do elemento raiz', i);
      const end = s.indexOf(']]>', i + 9);
      if (end === -1) return fail('CDATA nao terminado', i);
      i = end + 3;
      continue;
    }
    if (s.startsWith('<!DOCTYPE', i)) {
      if (sawElement || sawDoctype) return fail('DOCTYPE fora de posicao', i);
      sawDoctype = true;
      let j = i + 9;
      let depth = 0;
      let q = '';
      for (; j < s.length; j++) {
        const c = s[j];
        if (q) {
          if (c === q) q = '';
          continue;
        }
        if (c === '"' || c === "'") q = c;
        else if (c === '[') depth++;
        else if (c === ']') depth--;
        else if (c === '>' && depth === 0) break;
      }
      if (j >= s.length) return fail('DOCTYPE nao terminado', i);
      for (const m of s.slice(i, j + 1).matchAll(/<!ENTITY\s+([^\s%]+)(?:\s+(?:"([^"]*)"|'([^']*)'))?/g)) {
        entities.add(m[1]);
        if (m[2] !== undefined || m[3] !== undefined) entityValues.set(m[1], m[2] ?? m[3] ?? '');
      }
      i = j + 1;
      continue;
    }
    if (s.startsWith('<!', i)) return fail('marcacao "<!" desconhecida', i);

    if (s.startsWith('</', i)) {
      const end = s.indexOf('>', i);
      if (end === -1) return fail('tag de fechamento nao terminada', i);
      const name = s.slice(i + 2, end).trim();
      const top = stack.pop();
      if (!top) return fail(`fechamento </${name}> sem abertura correspondente`, i);
      if (top.name !== name) return fail(`fechamento </${name}> nao corresponde a <${top.name}>`, i);
      if (!stack.length) rootDone = true;
      i = end + 1;
      continue;
    }

    // tag de abertura
    TAGNAME.lastIndex = i + 1;
    const nm = TAGNAME.exec(s);
    if (!nm) return fail('"<" nao escapado ou nome de tag vazio', i);
    const name = nm[0];
    if (!NAME.test(name)) return fail(`nome de elemento invalido "${name.slice(0, 40)}"`, i);
    if (rootDone) return fail('segundo elemento raiz (conteudo apos o fechamento do root)', i);
    let j = TAGNAME.lastIndex;
    const attrs: Record<string, string> = {};
    let selfClose = false;
    for (;;) {
      WS.lastIndex = j;
      WS.exec(s);
      const hadWs = WS.lastIndex > j;
      j = WS.lastIndex;
      if (j >= s.length) return fail(`tag <${name}> nao terminada`, i);
      if (s[j] === '>') {
        j++;
        break;
      }
      if (s[j] === '/' && s[j + 1] === '>') {
        selfClose = true;
        j += 2;
        break;
      }
      if (!hadWs) return fail(`falta espaco entre atributos em <${name}>`, j);
      ATTR.lastIndex = j;
      const m = ATTR.exec(s);
      if (!m) return fail(`atributo malformado em <${name}>`, j);
      const aname = m[1];
      const val = m[2] ?? m[3] ?? '';
      if (Object.prototype.hasOwnProperty.call(attrs, aname)) return fail(`atributo duplicado "${aname}" em <${name}>`, j);
      if (val.includes('<')) return fail(`"<" em valor de atributo "${aname}"`, j);
      const e = checkRefs(val);
      if (e) return fail(`${e} (atributo "${aname}")`, j);
      attrs[aname] = val;
      j = ATTR.lastIndex;
    }

    const ns = new Map<string, string>();
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'xmlns') ns.set('', expand(v));
      else if (k.startsWith('xmlns:')) ns.set(k.slice(6), expand(v));
    }
    stack.push({ name, ns });
    const colon = name.indexOf(':');
    const prefix = colon > 0 ? name.slice(0, colon) : '';
    const elNs = resolve(prefix);
    if (prefix && elNs === null) return fail(`prefixo de namespace nao declarado "${prefix}" no elemento <${name}>`, i);
    for (const k of Object.keys(attrs)) {
      if (k === 'xmlns' || k.startsWith('xmlns:')) continue;
      const c = k.indexOf(':');
      if (c > 0 && resolve(k.slice(0, c)) === null) {
        return fail(`prefixo de namespace nao declarado "${k.slice(0, c)}" no atributo "${k}" de <${name}>`, i);
      }
    }
    if (!sawElement) {
      root = { name, localName: colon > 0 ? name.slice(colon + 1) : name, namespaceUri: elNs, attrs };
    }
    sawElement = true;
    if (selfClose) {
      stack.pop();
      if (!stack.length) rootDone = true;
    }
    i = j;
  }

  if (stack.length) return fail(`elemento <${stack[stack.length - 1].name}> nao fechado`, s.length);
  if (!root) return fail('documento sem elemento raiz', 0);
  return { ok: true, root };
}

export const SVG_NS = 'http://www.w3.org/2000/svg';

/** viewBox valido: 4 numeros, largura e altura > 0. */
export function isValidViewBox(v: string | undefined): boolean {
  if (v === undefined) return false;
  const parts = v.trim().split(/[\s,]+/);
  if (parts.length !== 4) return false;
  const n = parts.map(Number);
  return n.every(Number.isFinite) && n[2] > 0 && n[3] > 0;
}
