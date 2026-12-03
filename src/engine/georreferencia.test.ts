import { describe, expect, it } from 'vitest'
import { aplicarPonto, girarVetor, transformacaoPorPinos, transformarBase } from './georreferencia'
import { BASE_VAZIA } from './topografia'

describe('georreferenciamento por pinos', () => {
  it('um par: só deslocamento', () => {
    const t = transformacaoPorPinos({ de: [1000, 1000], para: [650000, 6700000] })
    expect(t.rotacao).toBe(0)
    expect(t.discrepancia).toBeNull()
    const [x, y] = aplicarPonto(t, [1010, 1020])
    expect(x).toBeCloseTo(650010, 9)
    expect(y).toBeCloseTo(6700020, 9)
  })

  it('dois pares: desloca e gira em torno do primeiro pino', () => {
    // desenho com o "norte" girado 90°: o eixo x do desenho aponta para o norte no mapa
    const t = transformacaoPorPinos({ de: [0, 0], para: [500, 500] }, { de: [100, 0], para: [500, 600] })
    expect(t.rotacao).toBeCloseTo(Math.PI / 2, 12)
    expect(t.discrepancia).toBeCloseTo(0, 9)
    const b = aplicarPonto(t, [100, 0])
    expect(b[0]).toBeCloseTo(500, 9)
    expect(b[1]).toBeCloseTo(600, 9)
    const c = aplicarPonto(t, [0, 50])
    expect(c[0]).toBeCloseTo(450, 9)
    expect(c[1]).toBeCloseTo(500, 9)
    const v = girarVetor(t, 10, 0)
    expect(v.dx).toBeCloseTo(0, 9)
    expect(v.dy).toBeCloseTo(10, 9)
  })

  it('preserva distâncias (escala 1) e informa a discrepância entre os pares', () => {
    const t = transformacaoPorPinos({ de: [0, 0], para: [10, 10] }, { de: [30, 40], para: [10, 61] })
    expect(t.discrepancia).toBeCloseTo(1, 9)
    const p = aplicarPonto(t, [30, 40])
    expect(Math.hypot(p[0] - 10, p[1] - 10)).toBeCloseTo(50, 9)
  })

  it('pinos coincidentes de um lado são recusados', () => {
    expect(() => transformacaoPorPinos({ de: [0, 0], para: [1, 1] }, { de: [0, 0], para: [5, 5] })).toThrow()
  })

  it('transforma curvas, ruas e pontos cotados mantendo as cotas', () => {
    const base = { ...BASE_VAZIA, curvas: [{ z: 12, pts: [[0, 0], [1, 0]] as [number, number][] }], ruas: [[[2, 2], [3, 3]] as [number, number][]], pontos: [{ x: 5, y: 5, z: 7 }] }
    const t = transformacaoPorPinos({ de: [0, 0], para: [100, 200] })
    const b = transformarBase(base, t)
    expect(b.curvas[0]).toEqual({ z: 12, pts: [[100, 200], [101, 200]] })
    expect(b.ruas[0][1]).toEqual([103, 203])
    expect(b.pontos[0]).toEqual({ x: 105, y: 205, z: 7 })
  })
})
