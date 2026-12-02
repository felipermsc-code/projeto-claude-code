import DxfParser from 'dxf-parser'
import type { Curva, PontoCotado, XY } from '../engine'

export type Papel = 'curvas' | 'ruas' | 'pontos' | 'ignorar'

export interface CamadaDxf {
  nome: string
  contagem: Record<string, number>
  papel: Papel
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ent = any

export interface DxfLido {
  entidades: Ent[]
  camadas: CamadaDxf[]
  /** extremos das coordenadas, para conferir se parecem UTM */
  limites: { xmin: number; ymin: number; xmax: number; ymax: number } | null
}

function papelPeloNome(nome: string, contagem: Record<string, number>): Papel {
  const n = nome.toUpperCase()
  if (/CURVA|NIVEL|NÍVEL|CN[_\- ]?|CONTOUR|TOPO|MESTRA|INTERM/.test(n)) return 'curvas'
  if (/PONTO|COTA|PT[_\- ]|SPOT|ELEV/.test(n)) return 'pontos'
  if (/RUA|VIA|QUADRA|LOTE|MEIO|GUIA|SARJETA|ARRUA|PASSEIO|CALCADA|CALÇADA|EIXO|STREET|ROAD/.test(n)) return 'ruas'
  if ((contagem.POINT ?? 0) > 0) return 'pontos'
  return 'ignorar'
}

export function lerDxf(texto: string): DxfLido {
  if (texto.startsWith('AutoCAD Binary DXF')) {
    throw new Error('DXF binário não suportado. Salve o arquivo como DXF ASCII (texto) no seu programa de CAD.')
  }
  let dxf: Ent
  try {
    dxf = new DxfParser().parseSync(texto)
  } catch (e) {
    throw new Error(`Não foi possível ler o DXF: ${(e as Error).message}`)
  }
  const entidades: Ent[] = dxf?.entities ?? []
  const porCamada = new Map<string, Record<string, number>>()
  let xmin = Infinity
  let ymin = Infinity
  let xmax = -Infinity
  let ymax = -Infinity
  const estende = (p?: { x: number; y: number }) => {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return
    xmin = Math.min(xmin, p.x)
    ymin = Math.min(ymin, p.y)
    xmax = Math.max(xmax, p.x)
    ymax = Math.max(ymax, p.y)
  }
  for (const e of entidades) {
    const c = porCamada.get(e.layer ?? '0') ?? {}
    c[e.type] = (c[e.type] ?? 0) + 1
    porCamada.set(e.layer ?? '0', c)
    ;(e.vertices ?? []).forEach(estende)
    estende(e.position ?? e.startPoint ?? e.center)
  }
  const camadas = [...porCamada]
    .map(([nome, contagem]) => ({ nome, contagem, papel: papelPeloNome(nome, contagem) }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
  return { entidades, camadas, limites: Number.isFinite(xmin) ? { xmin, ymin, xmax, ymax } : null }
}

export function pareceUTM(l: DxfLido['limites']): boolean {
  return !!l && l.xmin > 100000 && l.xmax < 900000 && l.ymin > 0 && l.ymax < 10000000
}

function numeroDoTexto(t: string | undefined): number | null {
  if (!t) return null
  const limpo = t.replace(/\\[A-Za-z][^;]*;|[{}]/g, '').trim().replace(',', '.')
  const m = limpo.match(/^[+-]?\d+(\.\d+)?$/)
  return m ? Number(limpo) : null
}

function pontosDaEntidade(e: Ent): XY[] {
  switch (e.type) {
    case 'LINE':
    case 'LWPOLYLINE':
    case 'POLYLINE': {
      const pts: XY[] = (e.vertices ?? []).map((v: Ent) => [v.x, v.y] as XY)
      if (e.shape && pts.length > 2) pts.push(pts[0])
      return pts
    }
    case 'ARC':
    case 'CIRCLE': {
      const a0 = e.type === 'ARC' ? e.startAngle : 0
      let a1 = e.type === 'ARC' ? e.endAngle : 2 * Math.PI
      if (a1 <= a0) a1 += 2 * Math.PI
      const n = Math.max(8, Math.ceil(((a1 - a0) * 36) / Math.PI))
      return Array.from({ length: n + 1 }, (_, i) => {
        const a = a0 + ((a1 - a0) * i) / n
        return [e.center.x + e.radius * Math.cos(a), e.center.y + e.radius * Math.sin(a)] as XY
      })
    }
    default:
      return []
  }
}

function cotaDaEntidade(e: Ent): number | null {
  const z =
    e.type === 'LWPOLYLINE'
      ? (e.elevation ?? e.vertices?.[0]?.z)
      : e.type === 'ARC' || e.type === 'CIRCLE'
        ? e.center?.z
        : e.vertices?.[0]?.z
  return Number.isFinite(z) ? z : null
}

export interface ResultadoImportacao {
  curvas: Curva[]
  ruas: XY[][]
  pontos: PontoCotado[]
  avisos: string[]
}

export function extrairBase(lido: DxfLido, papeis: Record<string, Papel>): ResultadoImportacao {
  const curvas: Curva[] = []
  const ruas: XY[][] = []
  const pontos: PontoCotado[] = []
  const pontosSemCota: { x: number; y: number }[] = []
  const textos: PontoCotado[] = []
  let curvasZero = 0

  for (const e of lido.entidades) {
    const papel = papeis[e.layer ?? '0'] ?? 'ignorar'
    if (papel === 'curvas') {
      const pts = pontosDaEntidade(e)
      if (pts.length < 2) continue
      const z = cotaDaEntidade(e)
      if (!z) curvasZero++
      curvas.push({ z: z ?? 0, pts })
    } else if (papel === 'ruas') {
      const pts = pontosDaEntidade(e)
      if (pts.length >= 2) ruas.push(pts)
    } else if (papel === 'pontos') {
      if (e.type === 'POINT' && e.position) {
        if (Number.isFinite(e.position.z) && e.position.z !== 0) pontos.push({ x: e.position.x, y: e.position.y, z: e.position.z })
        else pontosSemCota.push({ x: e.position.x, y: e.position.y })
      } else if ((e.type === 'TEXT' || e.type === 'MTEXT') && (e.startPoint || e.position)) {
        const v = numeroDoTexto(e.text)
        const p = e.startPoint ?? e.position
        if (v != null) textos.push({ x: p.x, y: p.y, z: v })
      }
    }
  }

  // pontos sem elevação recebem o valor do texto numérico mais próximo
  if (pontosSemCota.length && textos.length) {
    for (const p of pontosSemCota) {
      let m = textos[0]
      let d = Infinity
      for (const t of textos) {
        const dt = Math.hypot(t.x - p.x, t.y - p.y)
        if (dt < d) {
          d = dt
          m = t
        }
      }
      pontos.push({ x: p.x, y: p.y, z: m.z })
    }
  } else pontos.push(...textos)

  const avisos: string[] = []
  if (curvasZero && curvasZero === curvas.length)
    avisos.push('As curvas de nível não têm elevação (cota z = 0). Exporte-as em 3D do seu CAD, com a cota em cada curva.')
  else if (curvasZero) avisos.push(`${curvasZero} curva(s) sem elevação (z = 0) foram descartadas.`)
  if (pontosSemCota.length && !textos.length) avisos.push(`${pontosSemCota.length} ponto(s) sem cota e sem texto de cota foram ignorados.`)
  return { curvas: curvas.filter((c) => !(curvasZero < curvas.length && c.z === 0)), ruas, pontos, avisos }
}
