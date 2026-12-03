import { describe, expect, it } from 'vitest'
import { dimensionar } from '../engine'
import { projetoExemplo } from './exemplo'
import { coletores, degrauNoPV, montarPerfil, passoEscala } from './perfil'

describe('perfil longitudinal', () => {
  const p = projetoExemplo()
  const res = dimensionar(p.rede, p.parametros, p.materiais)

  it('lista os coletores', () => {
    expect(coletores(res)).toEqual([1, 2, 3])
  })

  it('coletor 1 vai da cabeceira ao exutório com distâncias acumuladas', () => {
    const perf = montarPerfil(p.rede, res, 1)!
    expect(perf.pontos.length).toBe(perf.segmentos.length + 1)
    expect(perf.pontos[0].cotaChegada).toBeNull()
    expect(perf.pontos.at(-1)!.cotaSaida).toBeNull()
    const soma = perf.segmentos.reduce((s, x) => s + x.r.extensao, 0)
    expect(perf.extensao).toBeCloseTo(soma, 6)
    perf.segmentos.forEach((s, i) => i && expect(s.x0).toBeCloseTo(perf.segmentos[i - 1].x1, 9))
  })

  it('afluente para na confluência, ou segue até o exutório', () => {
    const so = montarPerfil(p.rede, res, 2)!
    const ate = montarPerfil(p.rede, res, 2, true)!
    expect(so.segmentos.every((s) => s.r.coletor === 2)).toBe(true)
    expect(ate.segmentos.length).toBeGreaterThan(so.segmentos.length)
    expect(ate.segmentos.at(-1)!.r.coletor).toBe(1)
  })

  it('identifica o degrau no PV onde o tubo chega acima do fundo', () => {
    const q = { ...p, rede: { ...p.rede, nos: p.rede.nos.map((n) => (n.id === '14' ? { ...n, cotaFundoFixa: 34.5 } : n)) } }
    const r = dimensionar(q.rede, q.parametros, q.materiais)
    const perf = montarPerfil(q.rede, r, r.trechos.find((t) => t.trechoId === '12')!.coletor)!
    const pv14 = perf.pontos.find((x) => x.noId === '14')!
    expect(degrauNoPV(pv14)).toBeCloseTo(pv14.cotaChegada! - 34.5, 9)
    expect(degrauNoPV(pv14)).toBeGreaterThan(0.3)
    expect(perf.pontos.filter((x) => x.noId !== '14').every((x) => degrauNoPV(x) === 0)).toBe(true)
  })

  it('passos de escala redondos', () => {
    expect(passoEscala(100, 10)).toBe(10)
    expect(passoEscala(13, 5)).toBe(5)
    expect(passoEscala(7, 7)).toBe(1)
  })
})
