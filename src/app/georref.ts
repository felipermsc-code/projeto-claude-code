/**
 * Georreferenciamento do projeto por pinos (ver `engine/georreferencia`).
 * Os pinos são clicados no mapa (graus); o ponto "de" é lido no fuso atual
 * do projeto (onde o desenho está sendo mostrado) e o ponto "para" no fuso
 * do local de destino, que passa a ser o fuso do projeto.
 */
import { aplicarPonto, girarVetor, transformacaoPorPinos, transformarBase, type BaseTopografica, type Transformacao, type XY } from '../engine'
import { deUTM, fusoPara, paraUTM, type FusoUTM } from './geo'
import type { Projeto } from './store'

export interface LonLat {
  lon: number
  lat: number
}
export interface ParGeo {
  de: LonLat
  para: LonLat
}
/** o que se move: DWG importado e rede juntos, só o DWG ou só a rede */
export type AlvoGeorref = 'tudo' | 'base' | 'rede'

export interface ResultadoGeorref {
  projeto: Projeto
  transformacao: Transformacao
  /** PVs movidos com cota estimada por satélite (precisam ser consultados de novo) */
  cotasSatelite: number
}

function reprojetarBase(base: BaseTopografica, de: FusoUTM, para: FusoUTM): BaseTopografica {
  const f = ([x, y]: XY): XY => {
    const g = deUTM(de, x, y)
    const u = paraUTM(para, g.lon, g.lat)
    return [u.x, u.y]
  }
  return {
    ...base,
    curvas: base.curvas.map((c) => ({ ...c, pts: c.pts.map(f) })),
    ruas: base.ruas.map((r) => r.map(f)),
    pontos: base.pontos.map((p) => {
      const [x, y] = f([p.x, p.y])
      return { ...p, x, y }
    }),
  }
}

export function georreferenciarProjeto(p: Projeto, a: ParGeo, b: ParGeo | null, alvo: AlvoGeorref): ResultadoGeorref {
  const fuso = p.fuso
  if (!fuso) throw new Error('O projeto ainda não tem posição no mapa.')
  const novo = fusoPara(a.para.lon, a.para.lat)
  const local = (g: LonLat): XY => {
    const u = paraUTM(fuso, g.lon, g.lat)
    return [u.x, u.y]
  }
  const destino = (g: LonLat): XY => {
    const u = paraUTM(novo, g.lon, g.lat)
    return [u.x, u.y]
  }
  const t = transformacaoPorPinos({ de: local(a.de), para: destino(a.para) }, b ? { de: local(b.de), para: destino(b.para) } : null)
  const moverRede = alvo !== 'base'
  const moverBase = alvo !== 'rede'
  const mesmoFuso = novo.zona === fuso.zona && novo.sul === fuso.sul

  let cotasSatelite = 0
  const nos = p.rede.nos.map((n) => {
    if (moverRede) {
      if (n.cotaOrigem === 'relevo') cotasSatelite++
      const [x, y] = aplicarPonto(t, [n.x, n.y])
      return { ...n, x, y, ...deUTM(novo, x, y) }
    }
    if (mesmoFuso || n.lon == null) return n
    return { ...n, ...paraUTM(novo, n.lon, n.lat!) }
  })
  let base = p.base
  if (base) base = moverBase ? transformarBase(base, t) : mesmoFuso ? base : reprojetarBase(base, fuso, novo)
  const rotulos =
    moverRede && p.rotulos ? Object.fromEntries(Object.entries(p.rotulos).map(([id, v]) => [id, girarVetor(t, v.dx, v.dy)])) : p.rotulos

  return {
    projeto: { ...p, fuso: novo, base, rotulos, rede: { ...p.rede, nos } },
    transformacao: t,
    cotasSatelite,
  }
}
