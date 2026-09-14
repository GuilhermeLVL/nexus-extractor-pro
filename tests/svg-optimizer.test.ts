/**
 * Regressao do otimizador SVG (benchmark CA-03 quebrou 35 de 223 SVGs reais do Wikimedia Commons).
 * Execucao: npx tsx tests/svg-optimizer.test.ts
 */

import { sanitizeAndOptimizeSvg } from '../src/utils/forensicsAndProcessing';

let passed = 0;
let failed = 0;
const assert = (cond: boolean, name: string) => {
  if (cond) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}`);
    failed++;
  }
};

/** Verifica prefixos usados sem declaracao xmlns (o erro que o Chromium reportava). */
function undeclaredPrefixes(svg: string): string[] {
  const declared = new Set(['xml', 'xmlns', ...Array.from(svg.matchAll(/xmlns:([\w.-]+)\s*=/g), (m) => m[1])]);
  const used = new Set<string>();
  for (const m of svg.matchAll(/<\/?([\w.-]+):[\w.-]+/g)) used.add(m[1]);
  for (const m of svg.matchAll(/\s([\w.-]+):[\w.-]+\s*=/g)) if (m[1] !== 'xmlns') used.add(m[1]);
  return [...used].filter((p) => !declared.has(p));
}

const inkscape = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->
<svg
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:xlink="http://www.w3.org/1999/xlink"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   width="475.00"
   height="355.5"
   id="svg3973"
   sodipodi:version="0.32"
   inkscape:version="0.46"
   sodipodi:docname="mapa.svg">
  <metadata id="metadata7"><rdf:RDF><cc:Work rdf:about=""><dc:format>image/svg+xml</dc:format></cc:Work></rdf:RDF></metadata>
  <sodipodi:namedview id="base" pagecolor="#ffffff" inkscape:zoom="1.2" />
  <defs id="defs4">
    <linearGradient id="grad1"><stop offset="0.123456" style="stop-color:#000" id="stop1" /></linearGradient>
  </defs>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer" id="layer1">
    <rect width="467" height="300" x="0.000000" y="10.123456789" fill="url(#grad1)" id="rect2" />
    <path d="M 10.123456,20.987654 L 30.5555555,40.1" inkscape:connector-curvature="0" sodipodi:nodetypes="cc" id="path3" />
    <use xlink:href="#path3" x="5" y="5" />
    <text x="10" y="50" xml:space="preserve" id="text4"><tspan sodipodi:role="line">Ola   mundo</tspan></text>
  </g>
</svg>`;

console.log('\n[1] SVG do Inkscape (caso que quebrava no Chromium)');
const r = sanitizeAndOptimizeSvg(inkscape);
const out = r.cleanSvg;
assert(undeclaredPrefixes(out).length === 0, `nenhum prefixo sem declaracao (${undeclaredPrefixes(out).join(',') || 'ok'})`);
assert(!/sodipodi|inkscape/.test(out), 'atributos, elementos e namespaces do Inkscape/Sodipodi removidos juntos');
assert(!/<metadata/.test(out) && !/xmlns:(dc|cc|rdf)=/.test(out), 'metadata e namespaces dc/cc/rdf sem uso removidos');
assert(/xmlns:xlink=/.test(out) && /xlink:href="#path3"/.test(out), 'xmlns:xlink mantido porque xlink:href continua em uso');
assert(/<svg viewBox="0 0 475 355.5"/.test(out), 'viewBox vem do width/height da RAIZ (475.00 x 355.5), nao do <rect width="467">');
assert(/id="grad1"/.test(out) && /id="path3"/.test(out), 'IDs referenciados (url(#grad1), href="#path3") preservados');
assert(!/id="rect2"/.test(out) && !/id="layer1"/.test(out), 'IDs sem referencia removidos');
assert(/y="10.123"/.test(out) && /d="M10.123,20.988L30.556,40.1"/.test(out), `numeros arredondados para 3 casas e caminho compactado (${(out.match(/d="[^"]*"/) || [''])[0]})`);
assert(/Ola {3}mundo/.test(out), 'espacos dentro de <text> preservados');
assert(r.reductionPercentage >= 25, `reducao de bytes >= 25% neste arquivo (${r.reductionPercentage}%)`);

console.log('\n[2] SVG sem metadados nao e corrompido');
const simple = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>';
const s = sanitizeAndOptimizeSvg(simple);
assert(s.cleanSvg === simple, 'SVG ja enxuto permanece identico');
assert(s.reductionPercentage === 0, 'reducao 0% sem inventar ganho');

console.log('\n[3] width com unidade/percentual');
const pct = sanitizeAndOptimizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="50%"><rect width="10" height="10"/></svg>');
assert(!/viewBox/.test(pct.cleanSvg), 'nao cria viewBox a partir de percentuais');
const px = sanitizeAndOptimizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="64px" height="32px"><rect width="10" height="10"/></svg>');
assert(/viewBox="0 0 64 32"/.test(px.cleanSvg), 'aceita valores em px');

console.log('\n[4] Illustrator: entidades do DOCTYPE (quebravam com a remocao do DOCTYPE)');
const illustrator = `<?xml version="1.0"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
  <!ENTITY ns_svg "http://www.w3.org/2000/svg">
  <!ENTITY ns_xlink "http://www.w3.org/1999/xlink">
  <!ENTITY ns_ai "http://ns.adobe.com/AdobeIllustrator/10.0/">
]>
<svg version="1.1" xmlns="&ns_svg;" xmlns:xlink="&ns_xlink;" width="563.24" height="669.339" viewBox="0 0 563.24 669.339">
  <switch><foreignObject requiredExtensions="&ns_ai;" x="0" y="0" width="1" height="1"></foreignObject>
  <g><path d="M 0.50000,10.25000 L -0.7500,20" fill="#ffffff"/><use xlink:href="#p"/></g></switch>
</svg>`;
const il = sanitizeAndOptimizeSvg(illustrator).cleanSvg;
assert(!/&ns_\w+;/.test(il) && !/<!DOCTYPE/.test(il), 'entidades expandidas e DOCTYPE removido');
assert(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(il), 'xmlns resolvido para o namespace SVG real');
assert(/requiredExtensions="http:\/\/ns\.adobe\.com\/AdobeIllustrator\/10\.0\/"/.test(il), 'entidade em atributo de elemento filho expandida');
assert(/width="563\.24" height="669\.339" viewBox="0 0 563\.24 669\.339"/.test(il), 'dimensoes da raiz nao arredondadas');
assert(/d="M\.5,10\.25L-\.75,20"/.test(il), `caminho compactado sem perda (${(il.match(/d="[^"]*"/) || [''])[0]})`);
assert(/fill="#fff"/.test(il), 'cor #ffffff encurtada em atributo de cor');

console.log('\n[5] Cores com cara de hex em IDs nao sao alteradas');
const idHex = sanitizeAndOptimizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="aabbcc"/></defs><rect fill="url(#aabbcc)" stroke="#AABBCC"/></svg>').cleanSvg;
assert(/url\(#aabbcc\)/.test(idHex) && /id="aabbcc"/.test(idHex), 'url(#aabbcc) preservado');
assert(/stroke="#ABC"/.test(idHex), 'stroke="#AABBCC" encurtado');

console.log('\n[6] Expoente em caminho nao e corrompido');
const expo = sanitizeAndOptimizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M 1e-5,2 L 3, -4"/></svg>').cleanSvg;
assert(/d="M1e-5,2L3-4"/.test(expo), `expoente preservado (${(expo.match(/d="[^"]*"/) || [''])[0]})`);

console.log('\n[7] Otimizador principal com SVGO real');
{
  const { optimizeSvg } = await import('../src/utils/svgOptimizer');
  const svgo = await optimizeSvg(inkscape);
  assert(svgo.engine === 'svgo' && svgo.engineVersion === '4.1.0', `motor usado: ${svgo.engine} ${svgo.engineVersion ?? ''} ${svgo.error ?? ''}`);
  assert(undeclaredPrefixes(svgo.cleanSvg).length === 0, 'saida do SVGO sem prefixos nao declarados');
  assert(/viewBox="0 0 475(\.0+)? 355\.5"/.test(svgo.cleanSvg), 'viewBox da raiz presente apos SVGO');
  assert(svgo.reductionPercentage >= 25 && svgo.outputBytes < svgo.inputBytes, `reducao real ${svgo.reductionPercentage}% (${svgo.inputBytes} -> ${svgo.outputBytes} bytes)`);
  const ill = await optimizeSvg(illustrator);
  assert(ill.engine === 'svgo' && !/&ns_\w+;/.test(ill.cleanSvg), 'Illustrator com entidades passa pelo SVGO sem fallback');
  const broken = await optimizeSvg('<svg><g></svg');
  assert(broken.engine === 'regex-fallback' && Boolean(broken.error), `XML quebrado: fallback declarado com motivo (${(broken.error || '').slice(0, 60)})`);
  assert(/xlinkHref=/.test(svgo.reactComponent) || !/xlink:href/.test(svgo.cleanSvg), 'JSX converte xlink:href');
  const styled = await optimizeSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" style="fill-opacity:.5;stroke-width:2" stroke="#000"/></svg>');
  assert(!/style="/.test(styled.reactComponent), 'JSX nao contem style em string (invalido no React)');
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
