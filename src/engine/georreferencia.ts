/**
 * Georreferenciamento por pinos: leva um desenho (DWG importado e/ou rede)
 * de coordenadas locais para a posição real no mapa.
 *
 * Um par de pinos (ponto do desenho → ponto no mapa) dá só o deslocamento;
 * um segundo par dá também a rotação. A escala fica fixa em 1 (o desenho já
 * está em metros); a diferença entre as distâncias dos pares no desenho e no
 * mapa é informada como discrepância.
 */
import type { BaseTopografica, XY } from './topografia'

export interface ParPinos {
  /** ponto no desenho (coordenadas atuais, m) */
  de: XY
  /** ponto correspondente no mapa (m) */
  para: XY
}

export interface Transformacao {
  /** rotação (rad, anti-horária) em torno do primeiro pino */
  rotacao: number
  cos: number
  sin: number
  /** primeiro pino no desenho e no mapa */
  origem: XY
  destino: XY
  /** deslocamento do primeiro pino (m) */
  deslocamento: number
  /** distância entre os pinos no mapa menos a distância no desenho (m); null com um par só */
  discrepancia: number | null
}

/** Transformação rígida (deslocamento + rotação, escala 1) a partir de um ou dois pares de pinos. */
export function transformacaoPorPinos(a: ParPinos, b?: ParPinos | null): Transformacao {
  let rotacao = 0
  let discrepancia: number | null = null
  if (b) {
    const d1 = [b.de[0] - a.de[0], b.de[1] - a.de[1]]
    const d2 = [b.para[0] - a.para[0], b.para[1] - a.para[1]]
    const l1 = Math.hypot(d1[0], d1[1])
    const l2 = Math.hypot(d2[0], d2[1])
    if (l1 < 1e-6 || l2 < 1e-6) throw new Error('Os dois pinos de cada lado precisam estar em pontos diferentes.')
    rotacao = Math.atan2(d2[1], d2[0]) - Math.atan2(d1[1], d1[0])
    rotacao = Math.atan2(Math.sin(rotacao), Math.cos(rotacao))
    discrepancia = l2 - l1
  }
  return {
    rotacao,
    cos: Math.cos(rotacao),
    sin: Math.sin(rotacao),
    origem: a.de,
    destino: a.para,
    deslocamento: Math.hypot(a.para[0] - a.de[0], a.para[1] - a.de[1]),
    discrepancia,
  }
}

export function aplicarPonto(t: Transformacao, [x, y]: XY): XY {
  const dx = x - t.origem[0]
  const dy = y - t.origem[1]
  return [t.destino[0] + t.cos * dx - t.sin * dy, t.destino[1] + t.sin * dx + t.cos * dy]
}

/** Gira um vetor (deslocamento relativo, ex.: posição de rótulo) sem transladar. */
export function girarVetor(t: Transformacao, dx: number, dy: number): { dx: number; dy: number } {
  return { dx: t.cos * dx - t.sin * dy, dy: t.sin * dx + t.cos * dy }
}

export function transformarBase(base: BaseTopografica, t: Transformacao): BaseTopografica {
  return {
    ...base,
    curvas: base.curvas.map((c) => ({ ...c, pts: c.pts.map((p) => aplicarPonto(t, p)) })),
    ruas: base.ruas.map((r) => r.map((p) => aplicarPonto(t, p))),
    pontos: base.pontos.map((p) => {
      const [x, y] = aplicarPonto(t, [p.x, p.y])
      return { ...p, x, y }
    }),
  }
}
