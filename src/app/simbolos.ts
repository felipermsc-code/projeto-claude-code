/**
 * Símbolos do SANCa (escolhidos pelo usuário): o PV visto de cima é o
 * ícone do programa (cabeçalho e favicon, `public/favicon.svg`); a pegada,
 * cuja almofada é o tubo com a lâmina d'água, é o selo do fim do memorial.
 */

export const SIMBOLO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1d6fd8"/><path d="M6 32h12M46 32h12M32 46v12" stroke="#8ec5ff" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="32" r="15" fill="#fff"/><circle cx="32" cy="32" r="10.5" fill="none" stroke="#1d6fd8" stroke-width="2"/><path d="M24 29h16M24 35h16M29 24v16M35 24v16" stroke="#1d6fd8" stroke-width="1.6"/></svg>`

export const SIMBOLO_URL = `data:image/svg+xml,${encodeURIComponent(SIMBOLO_SVG)}`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Selo circular com a pegada, para o fim do memorial. */
export function seloSvg(data: string): string {
  const azul = '#1d6fd8'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" width="130" height="130" role="img" aria-label="Selo SANCa">
<defs>
<path id="selo-arco-sup" d="M 22 70 A 48 48 0 0 1 118 70"/>
<path id="selo-arco-inf" d="M 16 70 A 54 54 0 0 0 124 70"/>
<clipPath id="selo-almofada"><circle cx="70" cy="80" r="14"/></clipPath>
</defs>
<circle cx="70" cy="70" r="66" fill="#fff" stroke="${azul}" stroke-width="3"/>
<circle cx="70" cy="70" r="40" fill="none" stroke="${azul}" stroke-width="1" stroke-dasharray="2 2.5"/>
<text font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="${azul}" letter-spacing="2"><textPath href="#selo-arco-sup" startOffset="50%" text-anchor="middle">SANCa</textPath></text>
<text font-family="Arial, sans-serif" font-size="8" fill="${azul}" letter-spacing="0.6"><textPath href="#selo-arco-inf" startOffset="50%" text-anchor="middle">${esc(data)}</textPath></text>
<g fill="${azul}">
<ellipse cx="51" cy="66" rx="5.5" ry="7" transform="rotate(-20 51 66)"/>
<ellipse cx="62" cy="55" rx="5.5" ry="7.2" transform="rotate(-6 62 55)"/>
<ellipse cx="78" cy="55" rx="5.5" ry="7.2" transform="rotate(6 78 55)"/>
<ellipse cx="89" cy="66" rx="5.5" ry="7" transform="rotate(20 89 66)"/>
<circle cx="70" cy="80" r="14"/>
</g>
<rect x="54" y="83" width="32" height="12" fill="#8ec5ff" clip-path="url(#selo-almofada)"/>
<circle cx="70" cy="80" r="14" fill="none" stroke="${azul}" stroke-width="3"/>
</svg>`
}
