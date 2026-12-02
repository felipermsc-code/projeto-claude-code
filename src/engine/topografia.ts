/**
 * Base topográfica (curvas de nível, ruas, pontos cotados) e cálculo
 * automático da cota do terreno. Coordenadas planas em metros (UTM).
 */

export type XY = [number, number]

export interface Curva {
  z: number
  pts: XY[]
}

export interface PontoCotado {
  x: number
  y: number
  z: number
}

export interface BaseTopografica {
  curvas: Curva[]
  ruas: XY[][]
  pontos: PontoCotado[]
  /** raio de busca para cotas (m) */
  raioBusca: number
  /** número de linhas de busca (direções) na interpolação entre curvas */
  precisao: number
}

export const BASE_VAZIA: BaseTopografica = { curvas: [], ruas: [], pontos: [], raioBusca: 60, precisao: 16 }

export type OrigemCota = 'manual' | 'curvas' | 'pontos' | 'relevo'

export interface CotaCalculada {
  z: number
  origem: 'curvas' | 'pontos'
  /** curvas: interpolada entre duas curvas, ou só a mais próxima (topo/fundo de vale) */
  metodo: 'interpolada' | 'curva-proxima' | 'ponto-proximo'
  /** distância da informação usada (m) */
  distancia: number
}

interface Segmento {
  x1: number
  y1: number
  x2: number
  y2: number
  z: number
}

/** Índice espacial em grade para buscas rápidas na base topográfica. */
export class IndiceTopografico {
  private celula: number
  private segs = new Map<string, Segmento[]>()
  private pts = new Map<string, PontoCotado[]>()
  readonly base: BaseTopografica

  constructor(base: BaseTopografica, celula = 50) {
    this.base = base
    this.celula = celula
    for (const c of base.curvas) {
      for (let i = 1; i < c.pts.length; i++) {
        const [x1, y1] = c.pts[i - 1]
        const [x2, y2] = c.pts[i]
        const s = { x1, y1, x2, y2, z: c.z }
        for (const k of this.celulasDoRetangulo(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2))) {
          if (!this.segs.has(k)) this.segs.set(k, [])
          this.segs.get(k)!.push(s)
        }
      }
    }
    for (const p of base.pontos) {
      const k = this.chave(p.x, p.y)
      if (!this.pts.has(k)) this.pts.set(k, [])
      this.pts.get(k)!.push(p)
    }
  }

  get temCurvas() {
    return this.segs.size > 0
  }
  get temPontos() {
    return this.pts.size > 0
  }

  private chave(x: number, y: number) {
    return `${Math.floor(x / this.celula)},${Math.floor(y / this.celula)}`
  }
  private *celulasDoRetangulo(x0: number, y0: number, x1: number, y1: number) {
    for (let i = Math.floor(x0 / this.celula); i <= Math.floor(x1 / this.celula); i++)
      for (let j = Math.floor(y0 / this.celula); j <= Math.floor(y1 / this.celula); j++) yield `${i},${j}`
  }
  private segmentosPerto(x: number, y: number, r: number): Segmento[] {
    const vistos = new Set<Segmento>()
    for (const k of this.celulasDoRetangulo(x - r, y - r, x + r, y + r)) for (const s of this.segs.get(k) ?? []) vistos.add(s)
    return [...vistos]
  }

  /** Cota do ponto cotado mais próximo dentro do raio. */
  cotaPorPontos(x: number, y: number, raio = this.base.raioBusca): CotaCalculada | null {
    let melhor: PontoCotado | null = null
    let dMin = raio
    for (const k of this.celulasDoRetangulo(x - raio, y - raio, x + raio, y + raio))
      for (const p of this.pts.get(k) ?? []) {
        const d = Math.hypot(p.x - x, p.y - y)
        if (d <= dMin) {
          dMin = d
          melhor = p
        }
      }
    return melhor ? { z: melhor.z, origem: 'pontos', metodo: 'ponto-proximo', distancia: dMin } : null
  }

  /**
   * Interpolação nas curvas de nível pelas linhas de maior declive: lança
   * linhas em várias direções a partir do ponto, encontra a primeira curva
   * em cada sentido e interpola linearmente ao longo da linha cujo desnível
   * por metro é o maior. Em topos e fundos de vale (todas as curvas com a
   * mesma cota) usa a cota da curva mais próxima.
   */
  cotaPorCurvas(x: number, y: number, raio = this.base.raioBusca, direcoes = this.base.precisao): CotaCalculada | null {
    const segs = this.segmentosPerto(x, y, raio)
    if (!segs.length) return null
    const n = Math.max(4, Math.round(direcoes / 2) * 2)
    const acertos: ({ d: number; z: number } | null)[] = []
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n
      const dx = Math.cos(a)
      const dy = Math.sin(a)
      let melhor: { d: number; z: number } | null = null
      for (const s of segs) {
        const d = intersecaoRaio(x, y, dx, dy, s)
        if (d != null && d <= raio && (!melhor || d < melhor.d)) melhor = { d, z: s.z }
      }
      acertos.push(melhor)
    }
    let escolha: CotaCalculada | null = null
    let maiorDeclive = -1
    for (let i = 0; i < n / 2; i++) {
      const a = acertos[i]
      const b = acertos[i + n / 2]
      if (!a || !b || a.z === b.z) continue
      const declive = Math.abs(b.z - a.z) / (a.d + b.d)
      if (declive > maiorDeclive) {
        maiorDeclive = declive
        const z = a.d + b.d > 0 ? a.z + ((b.z - a.z) * a.d) / (a.d + b.d) : a.z
        escolha = { z, origem: 'curvas', metodo: 'interpolada', distancia: Math.min(a.d, b.d) }
      }
    }
    if (escolha) return escolha
    // topo, fundo de vale ou curva só de um lado: curva mais próxima
    let prox: { d: number; z: number } | null = null
    for (const s of segs) {
      const d = distanciaSegmento(x, y, s)
      if (d <= raio && (!prox || d < prox.d)) prox = { d, z: s.z }
    }
    return prox ? { z: prox.z, origem: 'curvas', metodo: 'curva-proxima', distancia: prox.d } : null
  }

  /** Cota do terreno: ponto cotado próximo tem preferência; senão, curvas. */
  cota(x: number, y: number): CotaCalculada | null {
    const p = this.temPontos ? this.cotaPorPontos(x, y, Math.min(this.base.raioBusca, 30)) : null
    if (p) return p
    return this.temCurvas ? this.cotaPorCurvas(x, y) : this.temPontos ? this.cotaPorPontos(x, y) : null
  }
}

/** Distância ao longo do raio (x,y)+t(dx,dy) até o segmento, ou null. */
function intersecaoRaio(x: number, y: number, dx: number, dy: number, s: Segmento): number | null {
  const ex = s.x2 - s.x1
  const ey = s.y2 - s.y1
  const den = dx * ey - dy * ex
  if (Math.abs(den) < 1e-12) return null
  const wx = s.x1 - x
  const wy = s.y1 - y
  const t = (wx * ey - wy * ex) / den
  const u = (wx * dy - wy * dx) / den
  return t >= 0 && u >= 0 && u <= 1 ? t : null
}

function distanciaSegmento(x: number, y: number, s: Segmento): number {
  const ex = s.x2 - s.x1
  const ey = s.y2 - s.y1
  const l2 = ex * ex + ey * ey
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - s.x1) * ex + (y - s.y1) * ey) / l2)) : 0
  return Math.hypot(x - (s.x1 + t * ex), y - (s.y1 + t * ey))
}

const cacheIndices = new WeakMap<BaseTopografica, IndiceTopografico>()
/** Índice da base, criado uma vez por base (a base é imutável). */
export function indiceDe(base: BaseTopografica): IndiceTopografico {
  let i = cacheIndices.get(base)
  if (!i) {
    i = new IndiceTopografico(base)
    cacheIndices.set(base, i)
  }
  return i
}
