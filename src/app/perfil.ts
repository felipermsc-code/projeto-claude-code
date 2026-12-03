import type { Rede, ResultadoCalculo, ResultadoTrecho } from '../engine'

export interface SegmentoPerfil {
  trechoId: string
  nome: string
  material: string
  /** distância acumulada no início e no fim do trecho (m) */
  x0: number
  x1: number
  r: ResultadoTrecho
}

export interface PontoPerfil {
  noId: string
  nome: string
  x: number
  cotaTerreno: number
  /** cota do coletor que chega (null no início) e que sai (null no fim) */
  cotaChegada: number | null
  cotaSaida: number | null
  /** fundo do PV (menor geratriz inferior entre todos os tubos ligados) */
  cotaFundo: number
  tipo: string
}

export interface Perfil {
  segmentos: SegmentoPerfil[]
  pontos: PontoPerfil[]
  extensao: number
}

/** Lista os coletores calculados (número e nome do primeiro trecho). */
export function coletores(res: ResultadoCalculo): number[] {
  return [...new Set(res.trechos.map((t) => t.coletor))].sort((a, b) => a - b)
}

/**
 * Monta o perfil de um coletor, de montante para jusante. Com `ateExutorio`,
 * segue pelos coletores de jusante até o fim da rede.
 */
export function montarPerfil(
  rede: Rede,
  res: ResultadoCalculo,
  coletor: number,
  ateExutorio = false,
  nomeMaterial: (id: string) => string = (id) => id,
): Perfil | null {
  const resT = new Map(res.trechos.map((t) => [t.trechoId, t]))
  const resN = new Map(res.nos.map((n) => [n.noId, n]))
  const nos = new Map(rede.nos.map((n) => [n.id, n]))
  const trechos = rede.trechos.filter((t) => resT.has(t.id))
  const saidas = new Map<string, typeof trechos>()
  for (const t of trechos) saidas.set(t.noMontante, [...(saidas.get(t.noMontante) ?? []), t])
  // numa derivação, segue o trecho do mesmo coletor; senão, o de maior vazão
  const proximo = (no: string, col: number) => {
    const ts = saidas.get(no) ?? []
    return ts.find((t) => resT.get(t.id)!.coletor === col) ?? [...ts].sort((a, b) => resT.get(b.id)!.vazaoJusanteFim - resT.get(a.id)!.vazaoJusanteFim)[0]
  }

  const doColetor = trechos.filter((t) => resT.get(t.id)!.coletor === coletor)
  if (!doColetor.length) return null
  const jusantes = new Set(doColetor.map((t) => t.noJusante))
  let atual = doColetor.find((t) => !jusantes.has(t.noMontante)) ?? doColetor[0]

  const segmentos: SegmentoPerfil[] = []
  let x = 0
  const visitados = new Set<string>()
  while (atual && !visitados.has(atual.id)) {
    visitados.add(atual.id)
    const r = resT.get(atual.id)!
    if (!ateExutorio && r.coletor !== coletor) break
    segmentos.push({ trechoId: atual.id, nome: atual.nome, material: nomeMaterial(r.materialId), x0: x, x1: x + r.extensao, r })
    x += r.extensao
    atual = proximo(atual.noJusante, r.coletor)
  }

  const pontos: PontoPerfil[] = []
  segmentos.forEach((s, i) => {
    const t = rede.trechos.find((tt) => tt.id === s.trechoId)!
    const anterior = segmentos[i - 1]
    const nm = nos.get(t.noMontante)!
    pontos.push({
      noId: nm.id,
      nome: nm.nome,
      x: s.x0,
      cotaTerreno: s.r.cotaTerrenoMontante,
      cotaChegada: anterior ? anterior.r.cotaColetorJusante : null,
      cotaSaida: s.r.cotaColetorMontante,
      cotaFundo: resN.get(nm.id)?.cotaFundo ?? s.r.cotaColetorMontante,
      tipo: resN.get(nm.id)?.tipoSugerido ?? nm.tipo,
    })
    if (i === segmentos.length - 1) {
      const nj = nos.get(t.noJusante)!
      pontos.push({
        noId: nj.id,
        nome: nj.nome,
        x: s.x1,
        cotaTerreno: s.r.cotaTerrenoJusante,
        cotaChegada: s.r.cotaColetorJusante,
        cotaSaida: null,
        cotaFundo: resN.get(nj.id)?.cotaFundo ?? s.r.cotaColetorJusante,
        tipo: resN.get(nj.id)?.tipoSugerido ?? nj.tipo,
      })
    }
  })
  return { segmentos, pontos, extensao: x }
}

/** Degrau no PV (m): quanto o tubo que chega fica acima do fundo da caixa. */
export function degrauNoPV(p: PontoPerfil): number {
  const d = p.cotaChegada != null ? p.cotaChegada - p.cotaFundo : 0
  return d > 0.005 ? d : 0
}

/** Passo "redondo" de escala (1, 2, 2,5 ou 5 × 10^n) para ~n divisões. */
export function passoEscala(intervalo: number, divisoes: number): number {
  const bruto = intervalo / Math.max(divisoes, 1)
  const p = Math.pow(10, Math.floor(Math.log10(bruto)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= bruto) return m * p
  return 10 * p
}
