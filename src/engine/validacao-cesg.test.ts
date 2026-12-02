import { describe, expect, it } from 'vitest'
import { laminaParaVazao } from './hidraulica'

/**
 * Validação contra resultados reais do programa de referência (CEsg 7.0.1),
 * fórmula universal. Em todos os trechos a vazão de projeto é a vazão
 * mínima (1,5 l/s). Valores da planilha de resultados enviada pelo usuário:
 * [trecho, DN (mm), I (m/m), k (mm), y/D, V (m/s), σ (Pa), Vc (m/s)]
 */
const CASOS: [string, number, number, number, number, number, number, number][] = [
  ['1-1', 100, 0.0415, 0.56, 0.24, 1.05, 5.72, 2.23],
  ['1-2', 100, 0.1, 0.17, 0.17, 1.63, 10.49, 1.94],
  ['1-3', 100, 0.0539, 0.46, 0.22, 1.18, 6.91, 2.15],
  ['1-4', 150, 0.01, 1.46, 0.22, 0.54, 1.89, 2.61],
  ['1-6', 150, 0.0183, 1.29, 0.18, 0.68, 3.01, 2.43],
  ['1-7', 150, 0.0081, 1.5, 0.23, 0.5, 1.62, 2.67],
  ['1-8', 200, 0.01, 1.48, 0.15, 0.52, 1.8, 2.55],
]

describe('hidráulica confere com o programa de referência', () => {
  it('ajuste de rugosidade "superior" reproduz o k reportado', async () => {
    const { rugosidadePelaVelocidade } = await import('./hidraulica')
    for (const [, , , k, , V] of CASOS) {
      const r = rugosidadePelaVelocidade('universal', 'superior', V)
      expect(r.metodo === 'universal' && Math.abs(r.k * 1000 - k)).toBeLessThanOrEqual(0.02)
    }
  })

  for (const [t, dn, I, k, yD, V, sigma, Vc] of CASOS) {
    it(`trecho ${t}`, () => {
      const l = laminaParaVazao(dn / 1000, I, 0.0015, { metodo: 'universal', k: k / 1000 })!
      expect(Math.abs(l.yD - yD)).toBeLessThanOrEqual(0.008)
      expect(Math.abs(l.velocidade - V) / V).toBeLessThan(0.01)
      expect(Math.abs(l.tensaoTrativa - sigma) / sigma).toBeLessThan(0.03)
      expect(Math.abs(l.velocidadeCritica - Vc)).toBeLessThanOrEqual(0.03)
    })
  }
})
