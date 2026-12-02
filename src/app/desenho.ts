/**
 * Desenho técnico independente de formato: as plantas e perfis registram
 * aqui suas entidades (em metros, coordenadas UTM ou locais), que depois
 * são convertidas para DXF, DWG ou para a pré-visualização em SVG.
 */
import { EscritorDxf } from './dxfEscrita'

export type Pt = [number, number]

export type Entidade =
  | { t: 'linha'; c: string; x1: number; y1: number; x2: number; y2: number; tracejada: boolean }
  | { t: 'polilinha'; c: string; pts: Pt[]; z: number; fechada: boolean }
  | { t: 'circulo'; c: string; x: number; y: number; r: number }
  | { t: 'ponto'; c: string; x: number; y: number; z: number }
  /** ha: 0 esquerda, 1 centro, 2 direita; va: 0 base, 2 meio, 3 topo; rot em graus */
  | { t: 'texto'; c: string; x: number; y: number; h: number; s: string; rot: number; ha: number; va: number }
  | { t: 'solido'; c: string; a: Pt; b: Pt; d: Pt }

export class Desenho {
  readonly camadas = new Map<string, number>()
  /** espessura de linha por camada (mm) */
  readonly pesos = new Map<string, number>()
  readonly entidades: Entidade[] = []
  /** escala do tracejado (LTSCALE) */
  escalaTracejado = 1

  camada(nome: string, cor: number, pesoMm = 0.18) {
    this.camadas.set(nome, cor)
    this.pesos.set(nome, pesoMm)
    return this
  }
  linha(c: string, x1: number, y1: number, x2: number, y2: number, tracejada = false) {
    this.entidades.push({ t: 'linha', c, x1, y1, x2, y2, tracejada })
  }
  polilinha(c: string, pts: Pt[], z = 0, fechada = false) {
    if (pts.length >= 2) this.entidades.push({ t: 'polilinha', c, pts, z, fechada })
  }
  circulo(c: string, x: number, y: number, r: number) {
    this.entidades.push({ t: 'circulo', c, x, y, r })
  }
  ponto(c: string, x: number, y: number, z = 0) {
    this.entidades.push({ t: 'ponto', c, x, y, z })
  }
  texto(c: string, x: number, y: number, h: number, s: string, rot = 0, ha = 0, va = 0) {
    this.entidades.push({ t: 'texto', c, x, y, h, s, rot, ha, va })
  }
  solido(c: string, a: Pt, b: Pt, d: Pt) {
    this.entidades.push({ t: 'solido', c, a, b, d })
  }

  /** Extremos do desenho (para enquadrar). */
  limites(): { x0: number; y0: number; x1: number; y1: number } | null {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    const e = (x: number, y: number) => {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
    for (const en of this.entidades) {
      if (en.t === 'linha') {
        e(en.x1, en.y1)
        e(en.x2, en.y2)
      } else if (en.t === 'polilinha') en.pts.forEach(([x, y]) => e(x, y))
      else if (en.t === 'circulo') {
        e(en.x - en.r, en.y - en.r)
        e(en.x + en.r, en.y + en.r)
      } else if (en.t === 'solido') [en.a, en.b, en.d].forEach(([x, y]) => e(x, y))
      else e(en.x, en.y)
    }
    return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null
  }
}

/** DXF R12 (texto). */
export function paraDxf(d: Desenho): Blob {
  const w = new EscritorDxf()
  w.escalaTracejado = d.escalaTracejado
  d.camadas.forEach((cor, nome) => w.camada(nome, cor))
  for (const e of d.entidades) {
    if (e.t === 'linha') w.linha(e.c, e.x1, e.y1, e.x2, e.y2, e.tracejada)
    else if (e.t === 'polilinha') w.polilinha(e.c, e.pts, e.z, e.fechada)
    else if (e.t === 'circulo') w.circulo(e.c, e.x, e.y, e.r)
    else if (e.t === 'ponto') w.ponto(e.c, e.x, e.y, e.z)
    else if (e.t === 'texto') w.texto(e.c, e.x, e.y, e.h, e.s, e.rot, e.ha, e.va)
    else w.solido(e.c, e.a, e.b, e.d)
  }
  return w.gerar()
}

/**
 * DWG no formato AutoCAD 2000 (AC1015), que abre em qualquer versão do
 * AutoCAD a partir de 2000 e nos principais programas de CAD. A biblioteca
 * é carregada só quando necessária.
 */
export async function paraDwg(d: Desenho): Promise<Blob> {
  const A = await import('@node-projects/acad-ts')
  const doc = new A.CadDocument()
  const cab = doc.header!
  cab.version = A.ACadVersion.AC1015
  cab.codePage = 'ANSI_1252'
  cab.lineTypeScale = d.escalaTracejado
  const camadas = new Map<string, InstanceType<typeof A.Layer>>()
  d.camadas.forEach((cor, nome) => {
    const l = new A.Layer(nome)
    l.color = new A.Color(cor)
    l.lineWeight = pesoDwg(d.pesos.get(nome) ?? 0.18) as never
    doc.layers!.add(l)
    camadas.set(nome, l)
  })
  const tracejado = new A.LineType('DASHED')
  tracejado.description = '__ __ __'
  for (const len of [1.25, -0.75]) {
    const s = new A.LineTypeSegment()
    s.length = len
    tracejado.addSegment(s)
  }
  doc.lineTypes!.add(tracejado)
  const camada = (nome: string) => {
    let l = camadas.get(nome)
    if (!l) {
      l = new A.Layer(nome)
      doc.layers!.add(l)
      camadas.set(nome, l)
    }
    return l
  }
  const ms = doc.modelSpace!.entities
  const xyz = (x: number, y: number, z = 0) => new A.XYZ(x, y, z)
  for (const e of d.entidades) {
    let ent
    if (e.t === 'linha') {
      const l = new A.Line()
      l.startPoint = xyz(e.x1, e.y1)
      l.endPoint = xyz(e.x2, e.y2)
      if (e.tracejada) l.lineType = tracejado
      ent = l
    } else if (e.t === 'polilinha') {
      const p = new A.LwPolyline(e.pts.map(([x, y]) => new A.XY(x, y)))
      p.elevation = e.z
      p.isClosed = e.fechada
      ent = p
    } else if (e.t === 'circulo') {
      const c = new A.Circle()
      c.center = xyz(e.x, e.y)
      c.radius = e.r
      ent = c
    } else if (e.t === 'ponto') {
      const p = new A.Point()
      p.location = xyz(e.x, e.y, e.z)
      ent = p
    } else if (e.t === 'texto') {
      const t = new A.TextEntity()
      t.value = e.s
      t.height = e.h
      t.rotation = (e.rot * Math.PI) / 180
      t.insertPoint = xyz(e.x, e.y)
      t.alignmentPoint = xyz(e.x, e.y)
      t.horizontalAlignment = e.ha as never
      t.verticalAlignment = e.va as never
      ent = t
    } else {
      const s = new A.Solid()
      s.firstCorner = xyz(...e.a)
      s.secondCorner = xyz(...e.b)
      s.thirdCorner = xyz(...e.d)
      s.fourthCorner = xyz(...e.d)
      ent = s
    }
    ent.layer = camada(e.c)
    ms.add(ent)
  }
  const bytes = A.DwgWriter.writeToBuffer(doc)
  return new Blob([new Uint8Array(bytes)], { type: 'application/acad' })
}

/** Espessuras padronizadas do AutoCAD (centésimos de mm). */
const PESOS_DWG = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211]
function pesoDwg(mm: number): number {
  const v = mm * 100
  return PESOS_DWG.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))
}
