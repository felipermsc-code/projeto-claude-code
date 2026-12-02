import { describe, expect, it } from 'vitest'
import { dimensionar } from './dimensionamento'
import { BANCO_PADRAO, MATERIAIS_PADRAO, PARAMETROS_PADRAO } from './padroes'
import { EMPOLAMENTO_COMPACTADO, escoramentoAutomatico, larguraVala, orcar, volumesPorFaixa } from './quantitativos'
import type { No, Rede } from './tipos'

const no = (id: string, x: number, cota: number): No => ({
  id,
  nome: id,
  x,
  y: 0,
  cotaTerreno: cota,
  vazaoPontualInicio: 0,
  vazaoPontualFim: 0,
  tipo: 'PV',
})

describe('largura de vala (tabelas do manual)', () => {
  it('PVC DN150 sem escoramento até 2 m: 0,50 m; 2–4 m: 0,60 m', () => {
    expect(larguraVala('pvc', 150, 1.5, 'sem')).toBe(0.5)
    expect(larguraVala('pvc', 150, 3, 'sem')).toBe(0.6)
  })
  it('PVC DN100 usa a linha "50 a 150"', () => {
    expect(larguraVala('pvc', 100, 1, 'metalico')).toBe(0.85)
  })
  it('escoramento especial acima de 4 m recebe +0,20 m', () => {
    expect(larguraVala('pvc', 300, 5, 'especial')).toBeCloseTo(0.9 + 0.2, 9)
  })
  it('célula vazia usa a classe seguinte (concreto 2–4 m sem escoramento → descontínuo)', () => {
    expect(larguraVala('concreto', 400, 3, 'sem')).toBe(1.2)
  })
  it('cerâmico DN375 usa a linha "375 e 400"', () => {
    expect(larguraVala('ceramico', 375, 1, 'descontinuo')).toBe(1.05)
  })
})

describe('volumes por faixa de profundidade', () => {
  it('vala de profundidade constante cai numa faixa só', () => {
    const v = volumesPorFaixa(10, 1, 1.5, 1.5)
    expect(v[0]).toBeCloseTo(15, 6)
    expect(v[1]).toBe(0)
  })
  it('vala de 1 a 3 m: soma = volume total, e parte acima de 2 m cai na 2ª faixa', () => {
    const v = volumesPorFaixa(100, 1, 1, 3)
    expect(v[0] + v[1]).toBeCloseTo(200, 3)
    // faixa 2–4 m: triângulo de 50 m × 1 m de altura → 25 m³
    expect(v[1]).toBeCloseTo(25, 1)
  })
})

describe('escoramento automático', () => {
  it('escolhe pela profundidade máxima da vala', () => {
    expect(escoramentoAutomatico(BANCO_PADRAO, 1.0)!.id).toBe('sem')
    expect(escoramentoAutomatico(BANCO_PADRAO, 2.5)!.id).toBe('descontinuo')
    expect(escoramentoAutomatico(BANCO_PADRAO, 5)!.id).toBe('especial')
  })
})

describe('orçamento', () => {
  const rede: Rede = {
    nos: [no('1', 0, 100), no('2', 80, 99.2), no('3', 160, 98.5)],
    trechos: [
      { id: '1', nome: 'T1', noMontante: '1', noJusante: '2' },
      { id: '2', nome: 'T2', noMontante: '2', noJusante: '3', pavimentoId: 'paralelepipedo' },
    ],
  }
  const res = dimensionar(rede, PARAMETROS_PADRAO, MATERIAIS_PADRAO)
  const o = orcar(rede, res, MATERIAIS_PADRAO, { ...BANCO_PADRAO, criterioVala: 'manual' })

  it('quantifica cada trecho', () => {
    expect(o.trechos).toHaveLength(2)
    for (const q of o.trechos) {
      expect(q.escavacao).toBeCloseTo(q.larguraVala * q.extensao * q.profValaMedia, 2)
      expect(q.reaterro).toBeCloseTo(q.escavacao - q.volumeTubo, 6)
      expect(q.areaPavimento).toBeCloseTo(q.larguraVala * q.extensao, 9)
    }
    expect(o.trechos[1].pavimentoId).toBe('paralelepipedo')
    expect(o.trechos[0].pavimentoId).toBe(BANCO_PADRAO.pavimentoPadraoId)
  })

  it('itens somam o custo direto e o BDI é aplicado', () => {
    const soma = o.itens.reduce((s, i) => s + i.total, 0)
    expect(o.custoDireto).toBeCloseTo(soma, 6)
    expect(o.total).toBeCloseTo(soma * (1 + BANCO_PADRAO.bdi / 100), 6)
  })

  it('tubulação totaliza a extensão da rede', () => {
    const forn = o.itens.filter((i) => i.descricao.startsWith('Fornecimento'))
    expect(forn.reduce((s, i) => s + i.quantidade, 0)).toBeCloseTo(160, 6)
  })

  it('PVs cobrados por metro de profundidade', () => {
    const pvs = o.itens.filter((i) => i.grupo.startsWith('Poços'))
    const prof = res.nos.reduce((s, n) => s + n.profundidade, 0)
    expect(pvs.reduce((s, i) => s + i.quantidade, 0)).toBeCloseTo(prof, 6)
  })

  it('aterro compactado aplica o empolamento', () => {
    const r2: Rede = { ...rede, trechos: rede.trechos.map((t) => ({ ...t, aterroCompactado: true })) }
    const o2 = orcar(r2, res, MATERIAIS_PADRAO, { ...BANCO_PADRAO, criterioVala: 'manual' })
    expect(o2.trechos[0].reaterro).toBeCloseTo(o.trechos[0].reaterro * EMPOLAMENTO_COMPACTADO, 6)
  })

  it('rede existente fica fora do orçamento', () => {
    const r2: Rede = { ...rede, trechos: rede.trechos.map((t) => (t.id === '2' ? { ...t, existente: true, diametroFixo: 150 } : t)) }
    const res2 = dimensionar(r2, PARAMETROS_PADRAO, MATERIAIS_PADRAO)
    const o2 = orcar(r2, res2, MATERIAIS_PADRAO, BANCO_PADRAO)
    expect(o2.trechos.map((q) => q.trechoId)).toEqual(['1'])
    const forn = o2.itens.filter((i) => i.descricao.startsWith('Fornecimento'))
    expect(forn.reduce((s, i) => s + i.quantidade, 0)).toBeCloseTo(80, 6)
  })

  it('avisa tubo sem preço no banco', () => {
    const o3 = orcar(rede, res, MATERIAIS_PADRAO, { ...BANCO_PADRAO, tubos: [] })
    expect(o3.avisos[0]).toContain('Sem preço')
  })
})
