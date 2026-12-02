import type { No, Trecho } from '../engine'
import { deUTM, fusoPara, paraUTM } from './geo'
import { projetoNovo, type Projeto } from './store'

/**
 * Projeto de demonstração: coletor principal com dois afluentes, sobre um
 * terreno fictício inclinado, para conhecer o programa.
 */
export function projetoExemplo(): Projeto {
  const lon0 = -48.5205
  const lat0 = -27.5965
  const fuso = fusoPara(lon0, lat0)
  const o = paraUTM(fuso, lon0, lat0)
  // terreno: plano inclinado para sudeste com uma leve ondulação
  const terreno = (x: number, y: number) => 42 - 0.018 * x + 0.011 * y + 0.6 * Math.sin(x / 70)

  const nos: No[] = []
  const trechos: Trecho[] = []
  const no = (dx: number, dy: number) => {
    const id = String(nos.length + 1)
    const x = o.x + dx
    const y = o.y + dy
    nos.push({
      id,
      nome: id,
      x,
      y,
      ...deUTM(fuso, x, y),
      cotaTerreno: Math.round(terreno(dx, dy) * 1000) / 1000,
      vazaoPontualInicio: 0,
      vazaoPontualFim: 0,
      tipo: 'PV',
    })
    return id
  }
  const liga = (a: string, b: string) => {
    const id = String(trechos.length + 1)
    trechos.push({ id, nome: `T${id}`, noMontante: a, noJusante: b })
  }
  const coletor = (pontos: [number, number][], destino?: string) => {
    const ids = pontos.map(([x, y]) => no(x, y))
    for (let i = 1; i < ids.length; i++) liga(ids[i - 1], ids[i])
    if (destino) liga(ids[ids.length - 1], destino)
    return ids
  }

  const principal = coletor([
    [0, 0],
    [80, -10],
    [160, -20],
    [240, -30],
    [320, -40],
    [400, -50],
    [480, -60],
    [560, -70],
  ])
  coletor(
    [
      [90, 240],
      [100, 160],
      [110, 80],
    ],
    principal[2],
  )
  coletor(
    [
      [330, 230],
      [340, 150],
      [350, 70],
    ],
    principal[5],
  )
  // grande contribuinte no início do segundo afluente
  nos[11].vazaoPontualInicio = 1.0
  nos[11].vazaoPontualFim = 2.0

  return {
    ...projetoNovo(),
    nome: 'Exemplo – loteamento',
    fuso,
    rede: { nos, trechos },
  }
}
