/**
 * Rótulo gráfico do PV no padrão de desenho de esgoto:
 *
 *   PV 3
 *   14,131 │
 *   ────── │ 1,05      (cota do terreno / cota de fundo · altura de escavação)
 *   13,081 │
 */
export interface DadosRotuloPV {
  nome: string
  ct: string | null
  cf: string | null
  h: string | null
}

export const PREFIXO_ROTULO = 'pv:'

export function idRotulo(d: DadosRotuloPV): string {
  return PREFIXO_ROTULO + encodeURIComponent(JSON.stringify(d))
}

export function desenharRotulo(id: string, escala = 2): ImageData | null {
  let d: DadosRotuloPV
  try {
    d = JSON.parse(decodeURIComponent(id.slice(PREFIXO_ROTULO.length)))
  } catch {
    return null
  }
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  const fonte = (px: number, peso = 600) => `${peso} ${px * escala}px Arial, Helvetica, sans-serif`
  const f = 11
  g.font = fonte(f)
  const wNome = g.measureText(d.nome).width
  const wCt = d.ct ? g.measureText(d.ct).width : 0
  const wCf = d.cf ? g.measureText(d.cf).width : 0
  const wFr = Math.max(wCt, wCf, d.ct ? 0 : g.measureText('sem cota').width)
  g.font = fonte(15, 600)
  const wH = d.h ? g.measureText(d.h).width : 0
  const pad = 3 * escala
  const lin = f * 1.25 * escala
  const W = Math.ceil(Math.max(wNome, wFr + (d.h ? wH + 8 * escala : 0)) + pad * 2)
  const H = Math.ceil(lin * 3 + pad * 2)
  c.width = W
  c.height = H

  g.fillStyle = 'rgba(255,255,255,0.82)'
  g.beginPath()
  g.roundRect?.(0, 0, W, H, 3 * escala)
  if (!g.roundRect) g.rect(0, 0, W, H)
  g.fill()

  g.textBaseline = 'middle'
  g.fillStyle = '#13202f'
  g.font = fonte(f, 700)
  g.fillText(d.nome, pad, pad + lin * 0.5)
  g.font = fonte(f)
  g.fillStyle = '#7a1d6f'
  if (!d.ct) {
    g.fillStyle = '#d1342f'
    g.fillText('sem cota', pad, pad + lin * 1.5)
  } else {
    g.fillText(d.ct, pad + (wFr - wCt), pad + lin * 1.5)
    if (d.cf) {
      g.strokeStyle = '#7a1d6f'
      g.lineWidth = escala
      g.beginPath()
      g.moveTo(pad, pad + lin * 2)
      g.lineTo(pad + wFr, pad + lin * 2)
      g.stroke()
      g.fillText(d.cf, pad + (wFr - wCf), pad + lin * 2.5)
    }
  }
  if (d.h) {
    g.font = fonte(15, 600)
    g.fillStyle = '#13202f'
    g.fillText(d.h, pad + wFr + 8 * escala, pad + lin * 2)
  }
  return g.getImageData(0, 0, W, H)
}
