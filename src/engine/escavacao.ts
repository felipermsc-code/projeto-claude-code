/**
 * Escavação de valas: escoramento e larguras pela tabela de solos da CORSAN
 * (Caderno de Encargos, Cap. 04 – Projeto e Execução de Valas, 2011) e
 * distância mínima para depósito do material escavado (NR-18 / CORSAN).
 */
import type { Rede, ResultadoCalculo } from './tipos'

export type TipoSolo = 'argila' | 'silte' | 'areia'
export type EscoramentoCorsan = 'sem' | 'blindagem-leve' | 'pontalete' | 'descontinuo' | 'continuo' | 'blindagem-pesada' | 'estaca-prancha'
/** NR-18: distância maior que metade da profundidade; CORSAN: no mínimo igual à profundidade. */
export type CriterioBotaFora = 'nr18' | 'corsan'

export const NOMES_ESCORAMENTO: Record<EscoramentoCorsan, string> = {
  sem: 'Sem escoramento',
  'blindagem-leve': 'Blindagem leve',
  pontalete: 'Pontaleteamento',
  descontinuo: 'Descontínuo de madeira',
  continuo: 'Contínuo de madeira',
  'blindagem-pesada': 'Blindagem pesada',
  'estaca-prancha': 'Estaca-prancha',
}
export const NOMES_SOLO: Record<TipoSolo, string> = { argila: 'Argila', silte: 'Silte', areia: 'Areia' }

/** Escoramento exigido pela tabela da CORSAN para a profundidade (m) e o solo. */
export function escoramentoCorsan(prof: number, solo: TipoSolo): EscoramentoCorsan {
  if (prof <= 1.25) return 'sem'
  if (prof < 1.76) return solo === 'areia' ? 'blindagem-leve' : 'sem'
  if (prof < 2.0) return solo === 'areia' ? 'blindagem-leve' : 'pontalete'
  if (prof < 3.0) return solo === 'argila' ? 'descontinuo' : 'continuo'
  if (prof < 6.0) return 'blindagem-pesada'
  return 'estaca-prancha'
}

/**
 * Larguras de vala (m) da tabela de solos da CORSAN, por diâmetro máximo da
 * faixa. Colunas: sem escoramento, blindagem leve, pontaleteamento,
 * madeira (descontínuo/contínuo, 2–3 m), blindagem pesada 3–4 m,
 * blindagem pesada 4–6 m, estaca-prancha (> 6 m); e o acréscimo para a
 * largura de pavimentação.
 */
const TABELA_CORSAN: [number, number[], number][] = [
  [150, [0.55, 0.75, 0.65, 0.85, 1.05, 1.35, 1.65], 0.4],
  [200, [0.6, 0.8, 0.7, 0.9, 1.1, 1.4, 1.7], 0.4],
  [300, [0.7, 0.9, 0.8, 1.0, 1.2, 1.5, 1.8], 0.6],
  [400, [0.8, 1.2, 0.9, 1.3, 1.5, 1.8, 2.1], 0.6],
  [500, [0.9, 1.4, 1.1, 1.5, 1.7, 2.0, 2.3], 0.6],
  [600, [1.05, 1.5, 1.2, 1.6, 1.8, 2.1, 2.4], 0.6],
  [700, [1.2, 1.6, 1.3, 1.7, 1.9, 2.2, 2.5], 0.6],
  [800, [1.3, 1.7, 1.4, 1.8, 2.0, 2.3, 2.6], 0.6],
  [900, [1.5, 1.8, 1.5, 1.9, 2.1, 2.4, 2.7], 0.6],
  [1000, [1.6, 1.9, 1.6, 2.0, 2.1, 2.5, 2.8], 0.6],
  [1200, [1.8, 2.1, 1.9, 2.3, 2.3, 2.7, 3.0], 0.6],
  [1500, [2.0, 2.4, 2.2, 2.5, 2.6, 3.0, 3.3], 0.6],
]

function coluna(esc: EscoramentoCorsan, prof: number): number {
  switch (esc) {
    case 'sem':
      return 0
    case 'blindagem-leve':
      return 1
    case 'pontalete':
      return 2
    case 'descontinuo':
    case 'continuo':
      return 3
    case 'blindagem-pesada':
      return prof < 4 ? 4 : 5
    case 'estaca-prancha':
      return 6
  }
}

/** Largura da vala e da pavimentação (m) pela tabela da CORSAN. */
export function larguraCorsan(diametro: number, prof: number, esc: EscoramentoCorsan): { vala: number; pavimento: number } {
  const linha = TABELA_CORSAN.find((l) => diametro <= l[0]) ?? TABELA_CORSAN[TABELA_CORSAN.length - 1]
  const vala = linha[1][coluna(esc, prof)]
  return { vala, pavimento: Math.round((vala + linha[2]) * 100) / 100 }
}

/** Distância mínima (m) da borda da vala para depositar o material escavado. */
export function distanciaBotaFora(prof: number, criterio: CriterioBotaFora): number {
  return criterio === 'corsan' ? prof : prof / 2
}

export const TEXTO_CRITERIO: Record<CriterioBotaFora, string> = {
  nr18: 'NR-18: material escavado a distância superior à metade da profundidade, medida da borda da vala',
  corsan: 'CORSAN (Cap. 04): material escavado a distância no mínimo igual à profundidade da vala',
}

export interface ValaTrecho {
  trechoId: string
  extensao: number
  diametro: number
  existente: boolean
  solo: TipoSolo
  profMontante: number
  profJusante: number
  profMax: number
  escoramento: EscoramentoCorsan
  larguraVala: number
  larguraPavimento: number
  /** distância mínima da borda da vala ao material escavado (m) */
  distanciaBotaFora: number
  volume: number
  /** geometria em UTM: contorno da vala e linhas-limite do material, de cada lado */
  contorno: [number, number][]
  limiteEsq: [number, number][]
  limiteDir: [number, number][]
}

export interface OpcoesEscavacao {
  soloPadrao: TipoSolo
  criterio: CriterioBotaFora
}

/** Planta de escavação: vala, escoramento e faixa livre de cada trecho. */
export function planoEscavacao(rede: Rede, res: ResultadoCalculo, op: OpcoesEscavacao): ValaTrecho[] {
  const nos = new Map(rede.nos.map((n) => [n.id, n]))
  const trechos = new Map(rede.trechos.map((t) => [t.id, t]))
  const out: ValaTrecho[] = []
  for (const r of res.trechos) {
    const t = trechos.get(r.trechoId)
    const a = t && nos.get(t.noMontante)
    const b = t && nos.get(t.noJusante)
    if (!t || !a || !b) continue
    const solo = t.tipoSolo ?? op.soloPadrao
    const h0 = r.profundidadeValaMontante
    const h1 = r.profundidadeValaJusante
    const hMax = Math.max(h0, h1)
    const esc = escoramentoCorsan(hMax, solo)
    const { vala, pavimento } = larguraCorsan(r.diametro, hMax, esc)
    const d = distanciaBotaFora(hMax, op.criterio)
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = -(b.y - a.y) / L
    const ny = (b.x - a.x) / L
    const off = (k: number): [[number, number], [number, number]] => [
      [a.x + nx * k, a.y + ny * k],
      [b.x + nx * k, b.y + ny * k],
    ]
    const [e1, e2] = off(vala / 2)
    const [d1, d2] = off(-vala / 2)
    out.push({
      trechoId: t.id,
      extensao: r.extensao,
      diametro: r.diametro,
      existente: r.existente,
      solo,
      profMontante: h0,
      profJusante: h1,
      profMax: hMax,
      escoramento: esc,
      larguraVala: vala,
      larguraPavimento: pavimento,
      distanciaBotaFora: d,
      volume: (vala * r.extensao * (h0 + h1)) / 2,
      contorno: [e1, e2, d2, d1, e1],
      limiteEsq: off(vala / 2 + d),
      limiteDir: off(-(vala / 2 + d)),
    })
  }
  return out
}
