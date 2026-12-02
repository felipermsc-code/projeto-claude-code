/**
 * Quantitativos e orçamento da rede dimensionada.
 *
 * Vala prismática de largura constante por trecho e profundidade variando
 * linearmente entre os PVs (profundidade do coletor + berço).
 */
import { valaPorCriterio, type CriterioBotaFora, type TipoSolo } from './escavacao'
import type { Material, Rede, ResultadoCalculo } from './tipos'

export type TabelaVala = 'pvc' | 'concreto' | 'ceramico'
/** Colunas das tabelas de largura de vala. */
export type ClasseEscoramento = 'sem' | 'descontinuo' | 'especial' | 'metalico'

export interface PrecoTubo {
  materialId: string
  diametro: number
  /** R$/m */
  fornecimento: number
  /** R$/m */
  assentamento: number
  /** largura mínima de vala (m): usada quando maior que a da tabela */
  larguraMinima?: number | null
  codigoFornecimento?: string | null
  codigoAssentamento?: string | null
}

export interface TipoPV {
  sigla: string
  descricao: string
  /** R$ por metro de profundidade */
  custoPorMetro: number
  codigo?: string | null
}

export interface Pavimento {
  id: string
  nome: string
  /** R$/m² */
  retirada: number
  /** R$/m² */
  recomposicao: number
  /** pavimento de passeio (NBR 17015: remoção com 0,10 m por lado em vez de 0,15 m) */
  passeio?: boolean
  codigoRetirada?: string | null
  codigoRecomposicao?: string | null
}

export interface Escoramento {
  id: string
  nome: string
  classe: ClasseEscoramento
  /** faixa de profundidade de vala em que é empregado (m) */
  profMin: number
  profMax: number
  /** R$/m² de parede de vala */
  custo: number
  codigo?: string | null
}

export interface BancoCustos {
  tubos: PrecoTubo[]
  pvs: TipoPV[]
  pavimentos: Pavimento[]
  escoramentos: Escoramento[]
  /** R$/m³ por faixa de profundidade: 0–2, 2–4, 4–6, acima de 6 m */
  escavacao: [number, number, number, number]
  /** R$/m³ */
  reaterro: number
  /** % sobre o custo direto */
  bdi: number
  pavimentoPadraoId: string
  escoramentoAutomatico: boolean
  /** escoramento usado quando o automático está desligado */
  escoramentoPadraoId: string
  aterroCompactadoPadrao: boolean
  /** larguras de vala: NBR 17015 (Tabela B.1), tabela de solos da CORSAN ou tabelas por material */
  criterioVala: 'nbr17015' | 'corsan' | 'manual'
  soloPadrao: TipoSolo
  criterioBotaFora: CriterioBotaFora
  /** códigos SINAPI da escavação por faixa e do reaterro */
  codigosEscavacao?: (string | null)[]
  codigoReaterro?: string | null
  /** referência da última importação SINAPI (arquivo, UF, data) */
  referenciaSinapi?: string
}

/** Fator de empolamento aplicado ao reaterro compactado. */
export const EMPOLAMENTO_COMPACTADO = 1.3
export const FAIXAS_ESCAVACAO = ['0 a 2 m', '2 a 4 m', '4 a 6 m', 'acima de 6 m'] as const
const LIMITES_FAIXA = [0, 2, 4, 6, Infinity]

/* ------------------------------------------------------------------ */
/* Larguras de vala                                                    */
/* ------------------------------------------------------------------ */

type Linha4 = [number | null, number | null, number | null, number | null]
/** [diâmetro máximo da linha, [prof. 0–2], [prof. 2–4]]; colunas: sem/pontalete, descontínuo/contínuo, especial, metálico-madeira */
type TabelaLarguras = [number, Linha4, Linha4][]

const _ = null
export const LARGURAS_VALA: Record<TabelaVala, TabelaLarguras> = {
  pvc: [
    [150, [0.5, 0.6, 0.65, 0.85], [0.6, 0.7, 0.75, 0.85]],
    [200, [0.55, 0.65, 0.7, 0.9], [0.65, 0.75, 0.8, 0.9]],
    [250, [0.6, 0.7, 0.75, 0.95], [0.7, 0.8, 0.85, 0.95]],
    [300, [0.65, 0.75, 0.8, 1.0], [0.75, 0.85, 0.9, 1.0]],
    [350, [0.7, 0.8, 0.85, 1.05], [0.8, 0.9, 0.95, 1.05]],
    [400, [0.75, 0.85, 0.9, 1.1], [0.85, 0.9, 1.0, 1.1]],
  ],
  concreto: [
    [300, [0.9, 1.0, 1.05, 1.35], [_, 1.1, 1.15, 1.25]],
    [400, [1.0, 1.1, 1.15, 1.35], [_, 1.2, 1.25, 1.35]],
    [500, [1.1, 1.2, 1.25, 1.45], [_, 1.3, 1.35, 1.45]],
    [600, [1.4, 1.5, 1.55, 1.75], [_, 1.6, 1.65, 1.75]],
    [700, [1.5, 1.6, 1.65, 1.85], [_, 1.7, 1.75, 1.85]],
    [800, [1.6, 1.7, 1.75, 1.95], [_, 1.8, 1.85, 1.95]],
    [900, [_, 2.0, 2.05, 2.25], [_, _, _, 2.25]],
    [1000, [_, _, _, _], [_, _, _, 2.4]],
    [1100, [_, _, _, _], [_, _, _, 2.5]],
    [1200, [_, _, _, _], [_, _, _, 2.6]],
    [1500, [_, _, _, _], [_, _, _, 2.9]],
  ],
  ceramico: [
    [100, [0.5, 0.6, 0.65, _], [0.6, 0.7, 0.75, _]],
    [150, [0.7, 0.8, 0.85, 1.05], [0.8, 0.9, 0.95, 1.05]],
    [200, [0.75, 0.85, 0.9, 1.1], [0.85, 0.95, 1.0, 1.1]],
    [250, [0.8, 0.9, 0.95, 1.15], [0.9, 1.0, 1.05, 1.15]],
    [300, [0.85, 0.95, 1.0, 1.2], [0.95, 1.05, 1.1, 1.2]],
    [350, [0.9, 1.0, 1.05, 1.25], [1.0, 1.1, 1.15, 1.25]],
    [400, [0.95, 1.05, 1.1, 1.3], [1.05, 1.15, 1.2, 1.3]],
    [450, [1.0, 1.1, 1.15, 1.35], [1.1, 1.2, 1.25, 1.35]],
  ],
}
const COLUNA: Record<ClasseEscoramento, number> = { sem: 0, descontinuo: 1, especial: 2, metalico: 3 }

/**
 * Largura de vala (m) pela tabela do material, diâmetro (mm), profundidade
 * média da vala (m) e classe do escoramento. Quando a célula da tabela não
 * existe, usa a classe de escoramento seguinte (mais robusta) disponível.
 * Acima de 4 m, acrescenta 0,20 m ao escoramento especial.
 */
export function larguraVala(tabela: TabelaVala, diametro: number, prof: number, classe: ClasseEscoramento): number {
  const t = LARGURAS_VALA[tabela]
  const linha = t.find((l) => diametro <= l[0]) ?? t[t.length - 1]
  const faixas = prof <= 2 ? [linha[1], linha[2]] : [linha[2], linha[1]]
  // primeiro a faixa de profundidade correta (classe pedida ou mais robusta);
  // só então a outra faixa
  for (const f of faixas) {
    for (let c = COLUNA[classe]; c < 4; c++) {
      const v = f[c]
      if (v != null) return v + (prof > 4 && c === COLUNA.especial ? 0.2 : 0)
    }
  }
  // tabela não cobre o diâmetro: regra geral D + 0,60 m
  return diametro / 1000 + 0.6
}

export function tabelaDoMaterial(m: Material | undefined): TabelaVala {
  if (m?.tabelaVala) return m.tabelaVala
  const n = (m?.nome ?? '').toLowerCase()
  if (n.includes('concreto')) return 'concreto'
  if (n.includes('cer')) return 'ceramico'
  return 'pvc'
}

/* ------------------------------------------------------------------ */
/* Cálculo                                                             */
/* ------------------------------------------------------------------ */

export interface QuantTrecho {
  trechoId: string
  extensao: number
  diametro: number
  materialId: string
  profValaMontante: number
  profValaJusante: number
  profValaMedia: number
  larguraVala: number
  /** volume de escavação por faixa de profundidade (m³) */
  escavacaoFaixas: [number, number, number, number]
  escavacao: number
  volumeTubo: number
  reaterro: number
  aterroCompactado: boolean
  escoramentoId: string
  areaEscoramento: number
  pavimentoId: string
  areaPavimento: number
  custoDireto: number
}

export interface ItemOrcamento {
  grupo: string
  descricao: string
  quantidade: number
  unidade: string
  custoUnitario: number
  total: number
}

export interface Orcamento {
  trechos: QuantTrecho[]
  itens: ItemOrcamento[]
  custoDireto: number
  bdi: number
  total: number
  avisos: string[]
}

/** Volume de vala por faixa de profundidade, com profundidade variando linearmente. */
export function volumesPorFaixa(L: number, B: number, h0: number, h1: number): [number, number, number, number] {
  const v: [number, number, number, number] = [0, 0, 0, 0]
  const N = 200
  for (let i = 0; i < N; i++) {
    const h = h0 + ((h1 - h0) * (i + 0.5)) / N
    for (let f = 0; f < 4; f++) {
      const a = LIMITES_FAIXA[f]
      const b = LIMITES_FAIXA[f + 1]
      if (h > a) v[f] += (Math.min(h, b) - a) * B * (L / N)
    }
  }
  return v
}

export function escoramentoAutomatico(banco: BancoCustos, profMax: number): Escoramento | undefined {
  const lista = banco.escoramentos
  return (
    lista.find((e) => profMax >= e.profMin - 1e-9 && profMax <= e.profMax + 1e-9) ??
    [...lista].sort((a, b) => b.profMax - a.profMax)[0]
  )
}

export function orcar(
  rede: Rede,
  res: ResultadoCalculo,
  materiais: Material[],
  banco: BancoCustos,
): Orcamento {
  const avisos: string[] = []
  const mats = new Map(materiais.map((m) => [m.id, m]))
  const trechos = new Map(rede.trechos.map((t) => [t.id, t]))
  const pav = new Map(banco.pavimentos.map((p) => [p.id, p]))
  const esc = new Map(banco.escoramentos.map((e) => [e.id, e]))
  const precoTubo = (mid: string, d: number) => banco.tubos.find((p) => p.materialId === mid && p.diametro === d)

  const qt: QuantTrecho[] = []
  for (const r of res.trechos) {
    const t = trechos.get(r.trechoId)
    if (!t || r.existente) continue // rede existente não entra no orçamento
    const L = r.extensao
    const h0 = r.profundidadeValaMontante
    const h1 = r.profundidadeValaJusante
    const hMed = (h0 + h1) / 2
    const hMax = Math.max(h0, h1)
    const p = (t.pavimentoId && pav.get(t.pavimentoId)) || pav.get(banco.pavimentoPadraoId) || banco.pavimentos[0]
    const larg =
      banco.criterioVala === 'manual'
        ? null
        : valaPorCriterio(banco.criterioVala, r.diametro, hMax, t.tipoSolo ?? banco.soloPadrao, !!p?.passeio)
    const e =
      (t.escoramentoId && esc.get(t.escoramentoId)) ||
      (banco.escoramentoAutomatico
        ? larg
          ? esc.get(larg.escoramento)
          : escoramentoAutomatico(banco, hMax)
        : esc.get(banco.escoramentoPadraoId)) ||
      banco.escoramentos[0]
    if (larg && banco.escoramentoAutomatico && !t.escoramentoId && !esc.get(larg.escoramento))
      avisos.push(`Escoramento "${larg.escoramento}" não está no banco de custos (sem custo)`)
    const pt = precoTubo(r.materialId, r.diametro)
    const B = larg
      ? larg.vala
      : Math.max(larguraVala(tabelaDoMaterial(mats.get(r.materialId)), r.diametro, hMed, e?.classe ?? 'sem'), pt?.larguraMinima ?? 0)
    const faixas = volumesPorFaixa(L, B, h0, h1)
    const escavacao = faixas.reduce((a, b) => a + b, 0)
    const D = r.diametro / 1000
    const volumeTubo = (Math.PI * D * D * L) / 4
    const compactado = t.aterroCompactado ?? banco.aterroCompactadoPadrao
    const reaterro = Math.max(0, escavacao - volumeTubo) * (compactado ? EMPOLAMENTO_COMPACTADO : 1)
    const areaEscoramento = 2 * L * hMed
    const areaPavimento = (larg ? larg.pavimento : B) * L
    if (!pt) avisos.push(`Sem preço para tubo ${mats.get(r.materialId)?.nome ?? r.materialId} DN ${r.diametro}`)
    const custoDireto =
      faixas.reduce((s, v, i) => s + v * banco.escavacao[i], 0) +
      reaterro * banco.reaterro +
      areaEscoramento * (e?.custo ?? 0) +
      areaPavimento * ((p?.retirada ?? 0) + (p?.recomposicao ?? 0)) +
      L * ((pt?.fornecimento ?? 0) + (pt?.assentamento ?? 0))
    qt.push({
      trechoId: r.trechoId,
      extensao: L,
      diametro: r.diametro,
      materialId: r.materialId,
      profValaMontante: h0,
      profValaJusante: h1,
      profValaMedia: hMed,
      larguraVala: B,
      escavacaoFaixas: faixas,
      escavacao,
      volumeTubo,
      reaterro,
      aterroCompactado: compactado,
      escoramentoId: e?.id ?? '',
      areaEscoramento,
      pavimentoId: p?.id ?? '',
      areaPavimento,
      custoDireto,
    })
  }

  // ---------- planilha orçamentária ----------
  const itens: ItemOrcamento[] = []
  const item = (grupo: string, descricao: string, quantidade: number, unidade: string, custoUnitario: number) => {
    if (quantidade <= 1e-9) return
    itens.push({ grupo, descricao, quantidade, unidade, custoUnitario, total: quantidade * custoUnitario })
  }

  const tubos = new Map<string, { mid: string; d: number; L: number }>()
  for (const q of qt) {
    const k = `${q.materialId}|${q.diametro}`
    const x = tubos.get(k) ?? { mid: q.materialId, d: q.diametro, L: 0 }
    x.L += q.extensao
    tubos.set(k, x)
  }
  for (const { mid, d, L } of [...tubos.values()].sort((a, b) => a.mid.localeCompare(b.mid) || a.d - b.d)) {
    const pt = precoTubo(mid, d)
    const nome = `${mats.get(mid)?.nome ?? mid} DN ${d}`
    item('Tubulação', `Fornecimento de tubo ${nome}`, L, 'm', pt?.fornecimento ?? 0)
    item('Tubulação', `Assentamento de tubo ${nome}`, L, 'm', pt?.assentamento ?? 0)
  }

  const pvs = new Map<string, { n: number; prof: number }>()
  for (const n of res.nos) {
    if (n.existente) continue
    const x = pvs.get(n.tipoSugerido) ?? { n: 0, prof: 0 }
    x.n++
    x.prof += n.profundidade
    pvs.set(n.tipoSugerido, x)
  }
  for (const [sigla, { n, prof }] of [...pvs].sort()) {
    const tipo = banco.pvs.find((p) => p.sigla === sigla)
    if (!tipo) avisos.push(`Tipo de PV ${sigla} sem custo no banco`)
    item('Poços de visita e similares', `${tipo?.descricao ?? sigla} (${sigla}) – ${n} un, prof. média ${(prof / n).toFixed(2).replace('.', ',')} m`, prof, 'm', tipo?.custoPorMetro ?? 0)
  }

  FAIXAS_ESCAVACAO.forEach((f, i) =>
    item('Movimento de terra', `Escavação de vala, profundidade ${f}`, qt.reduce((s, q) => s + q.escavacaoFaixas[i], 0), 'm³', banco.escavacao[i]),
  )
  const reat = qt.reduce((s, q) => s + q.reaterro, 0)
  item('Movimento de terra', 'Reaterro de vala' + (qt.some((q) => q.aterroCompactado) ? ' (compactado com empolamento de 30%)' : ''), reat, 'm³', banco.reaterro)

  for (const e of banco.escoramentos) {
    const a = qt.filter((q) => q.escoramentoId === e.id).reduce((s, q) => s + q.areaEscoramento, 0)
    if (e.custo > 0) item('Escoramento', `Escoramento ${e.nome}`, a, 'm²', e.custo)
  }
  for (const p of banco.pavimentos) {
    const a = qt.filter((q) => q.pavimentoId === p.id).reduce((s, q) => s + q.areaPavimento, 0)
    item('Pavimentação', `Retirada de pavimento – ${p.nome}`, p.retirada > 0 ? a : 0, 'm²', p.retirada)
    item('Pavimentação', `Recomposição de pavimento – ${p.nome}`, p.recomposicao > 0 ? a : 0, 'm²', p.recomposicao)
  }

  const custoDireto = itens.reduce((s, i) => s + i.total, 0)
  const bdi = (custoDireto * banco.bdi) / 100
  return { trechos: qt, itens, custoDireto, bdi, total: custoDireto + bdi, avisos: [...new Set(avisos)] }
}
