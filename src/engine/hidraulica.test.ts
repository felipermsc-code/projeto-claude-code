import { describe, expect, it } from 'vitest'
import {
  G,
  NU,
  declividadeMaximaVelocidade,
  declividadeMinimaTrativa,
  escoamento,
  laminaParaVazao,
  secaoCircular,
  vazaoParaLamina,
  velocidade,
  type EspecRugosidade,
} from './hidraulica'

const manning013: EspecRugosidade = { metodo: 'manning', ajuste: 'material', n: 0.013, k: 0.001 }

describe('seção circular', () => {
  it('seção plena', () => {
    const s = secaoCircular(0.3, 1)
    expect(s.area).toBeCloseTo((Math.PI * 0.3 ** 2) / 4, 10)
    expect(s.rh).toBeCloseTo(0.3 / 4, 10)
  })
  it('meia seção', () => {
    const s = secaoCircular(0.3, 0.5)
    expect(s.area).toBeCloseTo((Math.PI * 0.3 ** 2) / 8, 10)
    expect(s.rh).toBeCloseTo(0.3 / 4, 10)
    expect(s.larguraSuperficial).toBeCloseTo(0.3, 10)
  })
})

describe('fórmulas de resistência', () => {
  it('Manning a seção plena (valor de referência calculado à mão)', () => {
    // D = 0,30 m, n = 0,013, I = 0,005 → Q = 0,06838 m³/s
    const Q = vazaoParaLamina(0.3, 1, 0.005, { metodo: 'manning', n: 0.013 })
    expect(Q).toBeCloseTo(0.06838, 4)
  })
  it('fórmula universal satisfaz Colebrook-White para condutos livres', () => {
    const D = 0.3
    const I = 0.005
    const k = 0.001
    const Rh = D / 4
    const v = velocidade({ metodo: 'universal', k }, Rh, I)
    const f = (2 * G * D * I) / v ** 2
    const Re = (v * D) / NU
    const residuo = 1 / Math.sqrt(f) + 2 * Math.log10(k / (12 * Rh) + 2.51 / (Re * Math.sqrt(f)))
    expect(Math.abs(residuo)).toBeLessThan(1e-9)
  })
})

describe('lâmina para vazão', () => {
  it('inverte a função vazão', () => {
    const rug = { metodo: 'manning' as const, n: 0.013 }
    const Q = vazaoParaLamina(0.2, 0.42, 0.007, rug)
    const lam = laminaParaVazao(0.2, 0.007, Q, rug)!
    expect(lam.yD).toBeCloseTo(0.42, 6)
  })
  it('retorna null acima da capacidade máxima', () => {
    const rug = { metodo: 'manning' as const, n: 0.013 }
    const qPlena = vazaoParaLamina(0.15, 1, 0.005, rug)
    expect(laminaParaVazao(0.15, 0.005, qPlena * 1.2, rug)).toBeNull()
  })
})

describe('declividades limite', () => {
  it('Imin por tensão trativa reproduz NBR 9649 (0,0055·Qi^-0,47, σ = 1 Pa, n = 0,013)', () => {
    // pares vazão (l/s) × diâmetro (m) dentro da faixa usual de lâminas
    const casos: [number, number][] = [[1.5, 0.15], [3, 0.15], [8, 0.2], [20, 0.3]]
    for (const [qi, D] of casos) {
      const iMin = declividadeMinimaTrativa(D, qi / 1000, 1.0, manning013)
      const nbr = 0.0055 * Math.pow(qi, -0.47)
      expect(Math.abs(iMin - nbr) / nbr).toBeLessThan(0.1)
    }
  })
  it('na Imin a tensão trativa é igual à mínima', () => {
    const iMin = declividadeMinimaTrativa(0.15, 0.0015, 1.0, manning013)
    const { lamina } = escoamento(0.15, iMin, 0.0015, manning013)
    expect(lamina!.tensaoTrativa).toBeCloseTo(1.0, 2)
  })
  it('na Imax a velocidade é igual à máxima', () => {
    const iMax = declividadeMaximaVelocidade(0.15, 0.003, 3.0, manning013)
    const { lamina } = escoamento(0.15, iMax, 0.003, manning013)
    expect(lamina!.velocidade).toBeCloseTo(3.0, 2)
  })
})

describe('ajuste de rugosidade pela velocidade', () => {
  it('converge e usa n da curva', () => {
    const esp: EspecRugosidade = { metodo: 'manning', ajuste: 'inferior', n: 0.013, k: 0.001 }
    const { lamina, rugosidade } = escoamento(0.2, 0.01, 0.01, esp)
    expect(lamina).not.toBeNull()
    expect(rugosidade.metodo).toBe('manning')
    if (rugosidade.metodo === 'manning') {
      expect(rugosidade.n).toBeGreaterThan(0.0085)
      expect(rugosidade.n).toBeLessThan(0.0125)
    }
  })
})
