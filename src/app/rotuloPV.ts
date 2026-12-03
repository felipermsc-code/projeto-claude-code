/**
 * Rótulo gráfico do PV no traçado, no mesmo padrão da planta:
 *
 *            PV 3
 *   1,05   14,131 ───╮      altura de escavação · cota do terreno
 *          13,081     ╲     sobre o traço · cota de fundo embaixo;
 *                      ○    linha de chamada até o PV
 *
 * A imagem é centrada no PV e inclui a linha de chamada; o lado do bloco
 * acompanha o sentido do deslocamento (espelha quando vai para a direita).
 */
export interface DadosRotuloPV {
  nome: string
  ct: string | null
  cf: string | null
  h: string | null
  /** vetor do PV até a ponta da linha de chamada, em pixels de tela (y para baixo) */
  lx: number
  ly: number
}

export const PREFIXO_ROTULO = 'pv:'
const FONTE = 'Arial, Helvetica, sans-serif'

export function idRotulo(d: DadosRotuloPV): string {
  return PREFIXO_ROTULO + encodeURIComponent(JSON.stringify(d))
}

/** Medidas do bloco (px de tela), usadas também para saber onde clicar. */
export function medidasRotulo(d: Pick<DadosRotuloPV, 'nome' | 'ct' | 'cf' | 'h'>) {
  const c = document.createElement('canvas').getContext('2d')!
  c.font = `600 11px ${FONTE}`
  const wNome = c.measureText(d.nome).width
  c.font = `400 11px ${FONTE}`
  const wFr = Math.max(c.measureText(d.ct ?? 'sem cota').width, d.cf ? c.measureText(d.cf).width : 0) + 6
  c.font = `700 15px ${FONTE}`
  const wH = d.h ? c.measureText(d.h).width : 0
  return { wNome, wFr, wH }
}

export function desenharRotulo(id: string, escala = 2): ImageData | null {
  let d: DadosRotuloPV
  try {
    d = JSON.parse(decodeURIComponent(id.slice(PREFIXO_ROTULO.length)))
  } catch {
    return null
  }
  const { wNome, wFr, wH } = medidasRotulo(d)
  const esq = d.lx < 0
  const lin = 13
  const larguraBloco = Math.max(wNome + 4, wFr) + (d.h ? wH + 8 : 0)
  const alcance = Math.max(Math.abs(d.lx) + larguraBloco, Math.abs(d.ly) + lin * 2.2) + 6
  const W = Math.ceil(alcance * 2)
  const H = Math.ceil((Math.abs(d.ly) + lin * 2.2 + 6) * 2)
  const c = document.createElement('canvas')
  c.width = W * escala
  c.height = H * escala
  const g = c.getContext('2d')!
  g.scale(escala, escala)
  const cx = W / 2
  const cy = H / 2
  const ax = cx + d.lx
  const ay = cy + d.ly
  const fx0 = esq ? ax - wFr : ax
  const fx1 = esq ? ax : ax + wFr
  const roxo = '#7a1d6f'

  // fundo claro atrás dos textos, para não misturar com as linhas
  g.fillStyle = 'rgba(255,255,255,0.85)'
  const bx = esq ? fx0 - (d.h ? wH + 8 : 0) - 3 : fx0 - 3
  g.fillRect(bx, ay - lin * 1.9, larguraBloco + 6, lin * 3.1)

  // linha de chamada até a ponta do traço, e o traço
  const L = Math.hypot(d.lx, d.ly) || 1
  g.strokeStyle = roxo
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(cx + (d.lx / L) * 7, cy + (d.ly / L) * 7)
  g.lineTo(ax, ay)
  g.lineTo(esq ? fx0 : fx1, ay)
  g.stroke()

  g.textBaseline = 'alphabetic'
  g.font = `600 11px ${FONTE}`
  g.fillStyle = '#13202f'
  g.fillText(d.nome, fx0 + 2, ay - lin * 1.15)
  g.font = `400 11px ${FONTE}`
  g.fillStyle = d.ct ? roxo : '#d1342f'
  g.fillText(d.ct ?? 'sem cota', fx0 + 3, ay - 3)
  if (d.cf) {
    g.fillStyle = roxo
    g.textBaseline = 'top'
    g.fillText(d.cf, fx0 + 3, ay + 3)
  }
  if (d.h) {
    g.font = `700 15px ${FONTE}`
    g.fillStyle = '#13202f'
    g.textBaseline = 'middle'
    g.fillText(d.h, esq ? fx0 - wH - 6 : fx1 + 6, ay)
  }
  return g.getImageData(0, 0, W * escala, H * escala)
}
