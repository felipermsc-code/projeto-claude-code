import { describe, expect, it } from 'vitest'
import { dimensionar } from './dimensionamento'
import { distanciaBotaFora, escoramentoCorsan, larguraCorsan, planoEscavacao } from './escavacao'
import { BANCO_PADRAO, MATERIAIS_PADRAO, PARAMETROS_PADRAO } from './padroes'
import { orcar } from './quantitativos'
import type { No, Rede } from './tipos'

describe('tabela de solos da CORSAN', () => {
  it('escoramento por profundidade e solo', () => {
    expect(escoramentoCorsan(1.2, 'areia')).toBe('sem')
    expect(escoramentoCorsan(1.5, 'argila')).toBe('sem')
    expect(escoramentoCorsan(1.5, 'areia')).toBe('blindagem-leve')
    expect(escoramentoCorsan(1.8, 'silte')).toBe('pontalete')
    expect(escoramentoCorsan(2.5, 'argila')).toBe('descontinuo')
    expect(escoramentoCorsan(2.5, 'areia')).toBe('continuo')
    expect(escoramentoCorsan(4.2, 'argila')).toBe('blindagem-pesada')
    expect(escoramentoCorsan(6.5, 'argila')).toBe('estaca-prancha')
  })
  it('larguras de vala e de pavimento (valores da tabela)', () => {
    expect(larguraCorsan(150, 1.0, 'sem')).toEqual({ vala: 0.55, pavimento: 0.95 })
    expect(larguraCorsan(100, 1.9, 'pontalete')).toEqual({ vala: 0.65, pavimento: 1.05 })
    expect(larguraCorsan(200, 2.5, 'continuo')).toEqual({ vala: 0.9, pavimento: 1.3 })
    expect(larguraCorsan(300, 3.5, 'blindagem-pesada')).toEqual({ vala: 1.2, pavimento: 1.8 })
    expect(larguraCorsan(300, 4.5, 'blindagem-pesada')).toEqual({ vala: 1.5, pavimento: 2.1 })
    expect(larguraCorsan(600, 1.0, 'sem')).toEqual({ vala: 1.05, pavimento: 1.65 })
    expect(larguraCorsan(1500, 7, 'estaca-prancha')).toEqual({ vala: 3.3, pavimento: 3.9 })
  })
  it('distância do material escavado: NR-18 (h/2) e CORSAN (h)', () => {
    expect(distanciaBotaFora(2.4, 'nr18')).toBeCloseTo(1.2, 9)
    expect(distanciaBotaFora(2.4, 'corsan')).toBeCloseTo(2.4, 9)
  })
})

describe('planta de escavação e orçamento com critério CORSAN', () => {
  const no = (id: string, x: number, cota: number): No => ({ id, nome: id, x, y: 0, cotaTerreno: cota, vazaoPontualInicio: 0, vazaoPontualFim: 0, tipo: 'PV' })
  const rede: Rede = {
    nos: [no('1', 0, 100), no('2', 80, 100), no('3', 160, 100)],
    trechos: [
      { id: '1', nome: 'T1', noMontante: '1', noJusante: '2' },
      { id: '2', nome: 'T2', noMontante: '2', noJusante: '3', tipoSolo: 'areia' },
    ],
  }
  const res = dimensionar(rede, PARAMETROS_PADRAO, MATERIAIS_PADRAO)
  const plano = planoEscavacao(rede, res, { soloPadrao: 'argila', criterio: 'nr18' })

  it('gera vala, escoramento e faixa livre por trecho', () => {
    expect(plano).toHaveLength(2)
    for (const v of plano) {
      expect(v.contorno).toHaveLength(5)
      // limite do material a (B/2 + d) do eixo, de cada lado
      expect(Math.abs(v.limiteEsq[0][1])).toBeCloseTo(v.larguraVala / 2 + v.distanciaBotaFora, 9)
      expect(Math.abs(v.limiteDir[0][1])).toBeCloseTo(v.larguraVala / 2 + v.distanciaBotaFora, 9)
      expect(v.distanciaBotaFora).toBeCloseTo(v.profMax / 2, 9)
    }
    expect(plano[1].solo).toBe('areia')
  })

  it('orçamento usa largura de vala e de pavimento da CORSAN', () => {
    const o = orcar(rede, res, MATERIAIS_PADRAO, { ...BANCO_PADRAO, criterioVala: 'corsan' })
    o.trechos.forEach((q, i) => {
      expect(q.larguraVala).toBe(plano[i].larguraVala)
      expect(q.areaPavimento).toBeCloseTo(plano[i].larguraPavimento * q.extensao, 9)
      expect(q.escoramentoId).toBe(plano[i].escoramento)
    })
  })
})
