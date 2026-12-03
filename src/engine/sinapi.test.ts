import { describe, expect, it } from 'vitest'
import { BANCO_PADRAO } from './padroes'
import { aplicarSinapi, lerCsv, lerNumeroBR, lerTabelaSinapi, normalizarCodigo } from './sinapi'

describe('leitura da tabela SINAPI', () => {
  it('formato clássico: cabeçalho após linhas de título, uma coluna de preço', () => {
    const linhas = [
      ['SISTEMA NACIONAL DE PESQUISA DE CUSTOS E ÍNDICES DA CONSTRUÇÃO CIVIL'],
      ['PREÇOS DE INSUMOS - SC - 10/2026 - DESONERADO'],
      [],
      ['CÓDIGO', 'DESCRIÇÃO DO INSUMO', 'UNIDADE', 'ORIGEM DE PREÇO', 'PREÇO MEDIANO R$'],
      [9836, 'TUBO PVC SERIE NORMAL, ESGOTO PREDIAL, DN 100 MM', 'M', 'C', '23,45'],
      ['00009838', 'TUBO PVC ... DN 150', 'M', 'C', 1234.5],
      ['', 'linha sem código', '', '', '1,00'],
    ]
    const r = lerTabelaSinapi([{ nome: 'ISD', linhas }])
    expect(r.itens.get('9836')!.preco).toBeCloseTo(23.45, 9)
    expect(r.itens.get('9838')!.preco).toBeCloseTo(1234.5, 9)
    expect(r.itens.get('9838')!.unidade).toBe('M')
    expect(r.itens.size).toBe(2)
  })

  it('formato com uma coluna por UF, escolhendo a UF', () => {
    const linhas = [
      ['Código da Composição', 'Descrição', 'Unidade', 'Custo (R$)', '', ''],
      ['', '', '', 'RS', 'SC', 'SP'],
      [90084, 'ESCAVAÇÃO MECANIZADA DE VALA ATÉ 1,5 M', 'M3', '10,11', '12,34', '15,67'],
    ]
    const r = lerTabelaSinapi([{ nome: 'CSD', linhas }], 'SC')
    expect(r.ufs).toEqual(['RS', 'SC', 'SP'])
    expect(r.itens.get('90084')!.preco).toBeCloseTo(12.34, 9)
  })

  it('CSV com ponto e vírgula e aspas', () => {
    const csv = 'CODIGO;DESCRICAO;UNIDADE;PRECO\n94097;"PREPARO DE FUNDO DE VALA; COM ""BRITA""";M2;5,30\n'
    const r = lerTabelaSinapi([{ nome: 'csv', linhas: lerCsv(csv) }])
    expect(r.itens.get('94097')!.descricao).toBe('PREPARO DE FUNDO DE VALA; COM "BRITA"')
    expect(r.itens.get('94097')!.preco).toBeCloseTo(5.3, 9)
  })

  it('números e códigos', () => {
    expect(lerNumeroBR('1.234,56')).toBeCloseTo(1234.56, 9)
    expect(lerNumeroBR('R$ 12,5')).toBeCloseTo(12.5, 9)
    expect(lerNumeroBR(7)).toBe(7)
    expect(normalizarCodigo('00092210')).toBe('92210')
    expect(normalizarCodigo(92210)).toBe('92210')
  })
})

describe('aplicação dos preços ao banco', () => {
  it('atualiza itens com código, informa ausentes e unidades diferentes', () => {
    const banco = {
      ...BANCO_PADRAO,
      tubos: BANCO_PADRAO.tubos.map((t, i) => (i === 1 ? { ...t, codigoFornecimento: '9838' } : t)),
      pvs: BANCO_PADRAO.pvs.map((p, i) => (i === 0 ? { ...p, codigo: '89709' } : p)),
      codigosEscavacao: ['90084', null, null, null],
      codigoReaterro: '99999',
    }
    const itens = lerTabelaSinapi([
      {
        nome: 'x',
        linhas: [
          ['CODIGO', 'DESCRICAO', 'UNIDADE', 'PRECO'],
          ['9838', 'tubo', 'M', '45,10'],
          ['89709', 'PV', 'UN', '2.500,00'],
          ['90084', 'escavação', 'M3', '12,34'],
        ],
      },
    ]).itens
    const r = aplicarSinapi(banco, itens, 'SINAPI SC 10/2026')
    expect(r.atualizados).toBe(3)
    expect(r.banco.tubos[1].fornecimento).toBe(45.1)
    expect(r.banco.escavacao[0]).toBe(12.34)
    expect(r.banco.pvs[0].custoPorMetro).toBe(2500)
    // os demais códigos padrão do banco também são procurados
    expect(r.naoEncontrados).toContain('99999 (reaterro)')
    expect(r.naoEncontrados.some((x) => x.startsWith('9838'))).toBe(false)
    expect(r.avisosUnidade[0]).toContain('UN')
    expect(r.banco.referenciaSinapi).toBe('SINAPI SC 10/2026')
  })
})
