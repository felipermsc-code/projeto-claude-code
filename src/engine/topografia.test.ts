import { describe, expect, it } from 'vitest'
import { BASE_VAZIA, IndiceTopografico, type BaseTopografica, type Curva } from './topografia'

/** Terreno plano inclinado z = 100 - 0,05·x, curvas a cada 1 m (linhas verticais). */
function plano(): BaseTopografica {
  const curvas: Curva[] = []
  for (let z = 80; z <= 100; z++) {
    const x = (100 - z) / 0.05
    curvas.push({ z, pts: [[x, -200], [x, 200]] })
  }
  return { ...BASE_VAZIA, curvas }
}

/** Morro circular: z = 50 - 0,1·r, curvas circulares a cada 1 m. */
function morro(): BaseTopografica {
  const curvas: Curva[] = []
  for (let z = 40; z <= 49; z++) {
    const r = (50 - z) / 0.1
    const pts: [number, number][] = []
    for (let i = 0; i <= 72; i++) pts.push([r * Math.cos((i * Math.PI) / 36), r * Math.sin((i * Math.PI) / 36)])
    curvas.push({ z, pts })
  }
  return { ...BASE_VAZIA, curvas, raioBusca: 30 }
}

describe('cota por curvas de nível', () => {
  it('interpola corretamente num plano inclinado', () => {
    const idx = new IndiceTopografico(plano())
    for (const x of [30, 47.5, 111, 205]) {
      const c = idx.cotaPorCurvas(x, 12)!
      expect(c.metodo).toBe('interpolada')
      expect(c.z).toBeCloseTo(100 - 0.05 * x, 6)
    }
  })

  it('interpola em curvas circulares (encosta de morro)', () => {
    const idx = new IndiceTopografico(morro())
    const r = 43
    const c = idx.cotaPorCurvas(r * Math.cos(1), r * Math.sin(1))!
    expect(c.z).toBeCloseTo(50 - 0.1 * r, 1)
  })

  it('no topo do morro usa a curva mais próxima', () => {
    const idx = new IndiceTopografico(morro())
    const c = idx.cotaPorCurvas(0, 0)!
    expect(c.metodo).toBe('curva-proxima')
    expect(c.z).toBe(49)
  })

  it('fora do raio de busca não calcula', () => {
    const idx = new IndiceTopografico(plano())
    expect(idx.cotaPorCurvas(5000, 0)).toBeNull()
  })
})

describe('cota por pontos cotados', () => {
  const base: BaseTopografica = {
    ...BASE_VAZIA,
    pontos: [
      { x: 0, y: 0, z: 10 },
      { x: 20, y: 0, z: 12 },
    ],
  }
  it('usa o ponto mais próximo dentro do raio', () => {
    const idx = new IndiceTopografico(base)
    expect(idx.cotaPorPontos(15, 1)!.z).toBe(12)
    expect(idx.cotaPorPontos(3, 0)!.z).toBe(10)
    expect(idx.cotaPorPontos(500, 0)).toBeNull()
  })
  it('ponto cotado próximo tem preferência sobre as curvas', () => {
    const idx = new IndiceTopografico({ ...plano(), pontos: [{ x: 30, y: 12, z: 77 }] })
    expect(idx.cota(31, 12)!.z).toBe(77)
    expect(idx.cota(70, 12)!.origem).toBe('curvas')
  })
})
