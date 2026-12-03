/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import * as A from '@node-projects/acad-ts'
import { extrairBase } from './dxf'
import { lerDwg } from './dwgLeitura'

/** DWG de topografia sintético: plano z = 100 − 0,05·x. */
function dwgTopografia(versao: A.ACadVersion): ArrayBuffer {
  const doc = new A.CadDocument()
  doc.header!.version = versao
  const camada = (n: string) => {
    const l = new A.Layer(n)
    doc.layers!.add(l)
    return l
  }
  const curvas = camada('CURVAS_NIVEL')
  const mestras = camada('CURVAS_MESTRAS')
  const ruas = camada('QUADRAS')
  const pontos = camada('PONTOS_COTADOS')
  const ms = doc.modelSpace!.entities
  for (let z = 90; z <= 100; z++) {
    const x = (100 - z) / 0.05
    if (z % 5 === 0) {
      const p = new A.LwPolyline([new A.XY(x, -100), new A.XY(x, 100)])
      p.elevation = z
      p.layer = mestras
      ms.add(p)
    } else {
      // (a biblioteca não grava polilinha 3D; a leitura dela é testada com o DWG real acima)
      const p = new A.LwPolyline([new A.XY(x, -100), new A.XY(x, 0), new A.XY(x, 100)])
      p.elevation = z
      p.layer = curvas
      ms.add(p)
    }
  }
  const l = new A.Line()
  l.startPoint = new A.XYZ(0, 50, 0)
  l.endPoint = new A.XYZ(200, 50, 0)
  l.layer = ruas
  ms.add(l)
  const pt = new A.Point()
  pt.location = new A.XYZ(30, 10, 0)
  pt.layer = pontos
  ms.add(pt)
  const t = new A.TextEntity()
  t.value = '98,45'
  t.height = 1
  t.insertPoint = new A.XYZ(31, 11, 0)
  t.layer = pontos
  ms.add(t)
  const b = A.DwgWriter.writeToBuffer(doc)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

describe('importação de DWG real do AutoCAD 2018 (amostra do ACadSharp)', () => {
  it('lê polilinha 3D com as cotas dos vértices e ignora malhas', async () => {
    const { readFileSync } = await import('node:fs')
    const b = readFileSync(new URL('./__amostras__/sample_AC1032.dwg', import.meta.url))
    const lido = await lerDwg(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
    const polis = lido.entidades.filter((e) => e.type === 'POLYLINE')
    expect(polis).toHaveLength(1)
    expect(polis[0].vertices.map((v: { z: number }) => v.z)).toEqual([0, 5.5, 0, 5.5, 0].map((z) => expect.closeTo(z, 1)))
    expect(lido.entidades.filter((e) => e.type === 'LWPOLYLINE').length).toBe(21)
    expect(lido.entidades.filter((e) => e.type === 'TEXT').length).toBe(29)
  })
})

describe('importação de topografia em DWG', () => {
  for (const v of [A.ACadVersion.AC1015, A.ACadVersion.AC1032]) {
    it(`lê curvas de nível, ruas e pontos cotados — ${A.ACadVersion[v]}`, async () => {
      const lido = await lerDwg(dwgTopografia(v))
      const papeis = Object.fromEntries(lido.camadas.map((c) => [c.nome, c.papel]))
      expect(papeis).toMatchObject({ CURVAS_NIVEL: 'curvas', CURVAS_MESTRAS: 'curvas', QUADRAS: 'ruas', PONTOS_COTADOS: 'pontos' })
      const base = extrairBase(lido, papeis)
      expect(base.curvas).toHaveLength(11)
      expect(base.curvas.map((c) => c.z).sort((a, b) => a - b)).toEqual([90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100])
      expect(base.ruas).toHaveLength(1)
      // ponto sem cota recebe o valor do texto mais próximo
      expect(base.pontos).toEqual([{ x: 30, y: 10, z: 98.45 }])
      expect(base.avisos).toEqual([])
    })
  }
})
