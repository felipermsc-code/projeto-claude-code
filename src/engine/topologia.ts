import type { No, Observacao, Rede, Trecho } from './tipos'

export interface Topologia {
  /** trechos em ordem de cálculo (montante antes de jusante) */
  ordem: Trecho[]
  /** trechos que chegam a cada nó */
  chegadas: Map<string, Trecho[]>
  /** trechos que saem de cada nó (mais de um = derivação) */
  saida: Map<string, Trecho[]>
  /** fração da vazão do nó de montante que segue por cada trecho (1 sem derivação) */
  fracao: Map<string, number>
  /** número do coletor de cada trecho (1 = principal) */
  coletor: Map<string, number>
  extensao: Map<string, number>
  erros: Observacao[]
}

export function extensaoTrecho(t: Trecho, nos: Map<string, No>): number {
  if (t.extensao != null && t.extensao > 0) return t.extensao
  const a = nos.get(t.noMontante)
  const b = nos.get(t.noJusante)
  if (!a || !b) return 0
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Valida a rede (árvore orientada para o(s) exutório(s)), ordena os trechos
 * de montante para jusante e numera os coletores.
 */
export function analisarTopologia(rede: Rede): Topologia {
  const erros: Observacao[] = []
  const nos = new Map(rede.nos.map((n) => [n.id, n]))
  const chegadas = new Map<string, Trecho[]>()
  const saida = new Map<string, Trecho[]>()
  const extensao = new Map<string, number>()

  for (const t of rede.trechos) {
    if (!nos.has(t.noMontante) || !nos.has(t.noJusante)) {
      erros.push({ nivel: 'erro', trechoId: t.id, mensagem: 'Trecho ligado a nó inexistente' })
      continue
    }
    if (t.noMontante === t.noJusante) {
      erros.push({ nivel: 'erro', trechoId: t.id, mensagem: 'Trecho com nós inicial e final iguais' })
      continue
    }
    const L = extensaoTrecho(t, nos)
    if (!(L > 0)) {
      erros.push({ nivel: 'erro', trechoId: t.id, mensagem: 'Trecho com extensão nula' })
      continue
    }
    extensao.set(t.id, L)
    if (!saida.has(t.noMontante)) saida.set(t.noMontante, [])
    saida.get(t.noMontante)!.push(t)
    if (!chegadas.has(t.noJusante)) chegadas.set(t.noJusante, [])
    chegadas.get(t.noJusante)!.push(t)
  }

  // Ordenação topológica (Kahn): um trecho pode ser calculado quando todos
  // os trechos que chegam ao seu nó de montante já foram calculados.
  const validos = [...saida.values()].flat()
  const pendentes = new Map<string, number>()
  for (const t of validos) pendentes.set(t.id, (chegadas.get(t.noMontante) ?? []).length)
  const fila = validos.filter((t) => pendentes.get(t.id) === 0)
  const ordem: Trecho[] = []
  while (fila.length) {
    const t = fila.shift()!
    ordem.push(t)
    for (const prox of saida.get(t.noJusante) ?? []) {
      const p = pendentes.get(prox.id)! - 1
      pendentes.set(prox.id, p)
      if (p === 0) fila.push(prox)
    }
  }
  if (ordem.length < validos.length) {
    const presos = validos.filter((t) => !ordem.includes(t))
    for (const t of presos)
      erros.push({ nivel: 'erro', trechoId: t.id, mensagem: 'Trecho faz parte de um ciclo na rede' })
  }

  // divisão da vazão nas derivações: frações informadas (0–1) e o restante
  // repartido igualmente entre os trechos sem fração
  const fracao = new Map<string, number>()
  for (const [noId, ts] of saida) {
    if (ts.length === 1) {
      fracao.set(ts[0].id, 1)
      continue
    }
    const nome = nos.get(noId)?.nome ?? noId
    const informadas = ts.filter((t) => t.fracaoDerivacao != null)
    const soma = informadas.reduce((s, t) => s + t.fracaoDerivacao!, 0)
    const livres = ts.length - informadas.length
    if (soma > 1 + 1e-9 || (!livres && Math.abs(soma - 1) > 1e-6)) {
      erros.push({
        nivel: 'aviso',
        noId,
        mensagem: `Nó ${nome}: as frações da derivação somam ${(soma * 100).toFixed(1).replace('.', ',')}%; foram ajustadas proporcionalmente para 100%`,
      })
      // trechos sem fração ficam com zero; as informadas são normalizadas
      for (const t of ts) fracao.set(t.id, t.fracaoDerivacao != null && soma > 0 ? t.fracaoDerivacao / soma : 0)
    } else {
      for (const t of ts) fracao.set(t.id, t.fracaoDerivacao ?? (1 - soma) / livres)
    }
  }

  return { ordem, chegadas, saida, fracao, coletor: numerarColetores(ordem, chegadas, saida, extensao), extensao, erros }
}

/**
 * Numeração padrão de coletores: o caminho mais longo até o exutório é o
 * coletor 1; os demais são numerados na ordem em que encontram os coletores
 * já numerados, de montante para jusante.
 */
function numerarColetores(
  ordem: Trecho[],
  chegadas: Map<string, Trecho[]>,
  saida: Map<string, Trecho[]>,
  extensao: Map<string, number>,
): Map<string, number> {
  // comprimento do caminho mais longo a montante de cada trecho (inclusive)
  const montante = new Map<string, number>()
  for (const t of ordem) {
    const ch = chegadas.get(t.noMontante) ?? []
    const maior = Math.max(0, ...ch.map((c) => montante.get(c.id) ?? 0))
    montante.set(t.id, maior + (extensao.get(t.id) ?? 0))
  }
  const coletor = new Map<string, number>()
  let proximo = 1

  // sobe pelo afluente mais longo a partir de um trecho de jusante
  const caminhoAcima = (t: Trecho): Trecho[] => {
    const caminho = [t]
    let atual = t
    for (;;) {
      const ch = (chegadas.get(atual.noMontante) ?? []).filter((c) => !coletor.has(c.id))
      if (!ch.length) break
      atual = ch.reduce((a, b) => ((montante.get(a.id) ?? 0) >= (montante.get(b.id) ?? 0) ? a : b))
      caminho.push(atual)
    }
    return caminho.reverse() // montante → jusante
  }

  const exutorios = ordem
    .filter((t) => !saida.has(t.noJusante))
    .sort((a, b) => (montante.get(b.id) ?? 0) - (montante.get(a.id) ?? 0))

  for (const ex of exutorios) {
    const fila: Trecho[][] = []
    const principal = caminhoAcima(ex)
    principal.forEach((t) => coletor.set(t.id, proximo))
    proximo++
    fila.push(principal)
    while (fila.length) {
      const col = fila.shift()!
      for (const t of col) {
        const afluentes = (chegadas.get(t.noMontante) ?? []).filter((c) => !coletor.has(c.id))
        afluentes.sort((a, b) => (montante.get(b.id) ?? 0) - (montante.get(a.id) ?? 0))
        for (const a of afluentes) {
          if (coletor.has(a.id)) continue
          const ramo = caminhoAcima(a)
          ramo.forEach((r) => coletor.set(r.id, proximo))
          proximo++
          fila.push(ramo)
        }
      }
    }
  }
  return coletor
}
