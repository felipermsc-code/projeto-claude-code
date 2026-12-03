/**
 * Leitura de DWG (topografia) com @node-projects/acad-ts. As entidades são
 * convertidas para o formato simples usado pela importação (o mesmo das
 * regras de curvas de nível, ruas e pontos cotados em `dxf.ts`).
 */
import type { DxfLido } from './dxf'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ent = any
type P = { x: number; y: number; z?: number }

const pt = (v: any): P => ({ x: v.x, y: v.y, z: v.z ?? 0 })

/** Converte uma entidade do DWG para o formato simples; null se não interessa. */
function converter(e: Ent, layer: string): Ent | null {
  switch (String(e.objectName ?? '')) {
    case 'LINE':
      return { type: 'LINE', layer, vertices: [pt(e.startPoint), pt(e.endPoint)] }
    case 'LWPOLYLINE':
      return {
        type: 'LWPOLYLINE',
        layer,
        elevation: e.elevation ?? 0,
        shape: !!e.isClosed,
        vertices: [...e.vertices].map((v: any) => ({ x: v.location.x, y: v.location.y })),
      }
    case 'POLYLINE': {
      // malhas (polygon mesh 16, polyface mesh 64) também são POLYLINE: ignorar
      if ((e.flags ?? 0) & (16 | 64)) return null
      // 2D: cota no campo elevation; 3D: cota em cada vértice
      const vs = [...e.vertices].filter((v: any) => v.location).map((v: any) => pt(v.location))
      if (e.elevation) vs.forEach((v) => (v.z = v.z || e.elevation))
      return { type: 'POLYLINE', layer, shape: !!e.isClosed, vertices: vs }
    }
    case 'ARC':
      return { type: 'ARC', layer, center: pt(e.center), radius: e.radius, startAngle: e.startAngle, endAngle: e.endAngle }
    case 'CIRCLE':
      return { type: 'CIRCLE', layer, center: pt(e.center), radius: e.radius }
    case 'POINT':
      return { type: 'POINT', layer, position: pt(e.location) }
    case 'TEXT':
      return { type: 'TEXT', layer, startPoint: pt(e.insertPoint), text: String(e.value ?? '') }
    case 'MTEXT':
      return { type: 'MTEXT', layer, position: pt(e.insertPoint), text: String(e.value ?? '') }
    default:
      return null
  }
}

/** Lê um DWG e devolve entidades e camadas no formato da importação. */
export async function lerDwg(bytes: ArrayBuffer): Promise<DxfLido & { ignoradas: number }> {
  const { DwgReader } = await import('@node-projects/acad-ts')
  let doc
  try {
    doc = DwgReader.readFromStream(bytes, () => {})
  } catch (e) {
    throw new Error(`Não foi possível ler o DWG: ${(e as Error).message}`)
  }
  const entidades: Ent[] = []
  let ignoradas = 0
  for (const e of doc.modelSpace!.entities) {
    const layer = (e as Ent).layer?.name ?? '0'
    const c = converter(e, layer)
    if (c) entidades.push(c)
    else ignoradas++
  }
  // mesmo resumo de camadas e limites da importação
  const { resumir } = await import('./dxf')
  return { ...resumir(entidades), ignoradas }
}
