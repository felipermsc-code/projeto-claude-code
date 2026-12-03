/**
 * Ligação do banco de custos à tabela SINAPI (Caixa) pelo código dos itens.
 *
 * O leitor é tolerante ao formato: procura em cada planilha a linha de
 * cabeçalho com "Código", e as colunas de descrição, unidade e preço/custo.
 * No formato com uma coluna de preço por UF (AC, AL, ..., TO), usa a UF
 * escolhida.
 */
import { FAIXAS_ESCAVACAO, LARGURAS_ESCAVACAO, type BancoCustos } from './quantitativos'

export interface ItemSinapi {
  codigo: string
  descricao: string
  unidade: string
  preco: number
}

export interface LeituraSinapi {
  itens: Map<string, ItemSinapi>
  /** UFs encontradas como colunas de preço (formato com uma coluna por estado) */
  ufs: string[]
  planilhasLidas: string[]
}

const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ')

type Celula = string | number | boolean | Date | null | undefined

export function normalizarCodigo(c: Celula): string {
  const s = String(c ?? '').trim()
  if (/^\d+(\.0+)?$/.test(s)) return String(parseInt(s, 10))
  return s.toUpperCase().replace(/\s+/g, '')
}

export function lerNumeroBR(v: Celula): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v ?? '').trim().replace(/R\$\s*/i, '')
  if (!s) return null
  // 1.234,56 → 1234.56 ; 1234.56 → 1234.56
  const t = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

const texto = (c: Celula) => String(c ?? '').trim()
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Lê as planilhas do SINAPI (linhas de células). `uf` escolhe a coluna no formato por estado. */
export function lerTabelaSinapi(planilhas: { nome: string; linhas: Celula[][] }[], uf?: string): LeituraSinapi {
  const itens = new Map<string, ItemSinapi>()
  const ufsEncontradas = new Set<string>()
  const lidas: string[] = []

  for (const { nome, linhas } of planilhas) {
    let cab = -1
    for (let i = 0; i < Math.min(linhas.length, 40); i++) {
      if ((linhas[i] ?? []).some((c) => /^c[oó]d/i.test(texto(c)))) {
        cab = i
        break
      }
    }
    if (cab < 0) continue
    // o cabeçalho pode ocupar duas linhas (ex.: "Custo (R$)" em cima e as UFs embaixo)
    const h1 = (linhas[cab] ?? []).map((c) => semAcento(texto(c)))
    const h2 = (linhas[cab + 1] ?? []).map((c) => texto(c))
    const largura = Math.max(h1.length, h2.length)
    const col = (re: RegExp) => h1.findIndex((h) => re.test(h))
    const cCod = col(/^cod/)
    const cDesc = col(/descri/)
    const cUn = col(/^unid|^un\.?$/)
    if (cCod < 0) continue

    // colunas por UF (na linha do cabeçalho ou na seguinte)
    const colUF = new Map<string, number>()
    let linhaDados = cab + 1
    for (let j = 0; j < largura; j++) {
      const a = texto(linhas[cab]?.[j]).toUpperCase()
      const b = h2[j]?.toUpperCase()
      if (UFS.includes(a)) colUF.set(a, j)
      else if (UFS.includes(b)) colUF.set(b, j)
    }
    if (colUF.size && [...colUF.values()].some((j) => UFS.includes(h2[j]?.toUpperCase()))) linhaDados = cab + 2
    colUF.forEach((_, k) => ufsEncontradas.add(k))

    let cPreco = -1
    if (colUF.size) cPreco = uf && colUF.has(uf) ? colUF.get(uf)! : -1
    else {
      const candidatas = h1.map((h, j) => [h, j] as const).filter(([h]) => /preco|custo/.test(h))
      cPreco = (candidatas.find(([h]) => /mediano|total/.test(h)) ?? candidatas[0])?.[1] ?? -1
    }
    if (cPreco < 0) continue

    let n = 0
    for (let i = linhaDados; i < linhas.length; i++) {
      const l = linhas[i] ?? []
      const codigo = normalizarCodigo(l[cCod])
      const preco = lerNumeroBR(l[cPreco])
      if (!codigo || !/\d/.test(codigo) || preco == null) continue
      itens.set(codigo, { codigo, descricao: cDesc >= 0 ? texto(l[cDesc]) : '', unidade: cUn >= 0 ? texto(l[cUn]) : '', preco })
      n++
    }
    if (n) lidas.push(`${nome} (${n} itens)`)
  }
  return { itens, ufs: [...ufsEncontradas].sort(), planilhasLidas: lidas }
}

/** Lê CSV (separador ; , ou tabulação) como linhas de células. */
export function lerCsv(txt: string): string[][] {
  const linhas = txt.replace(/^﻿/, '').split(/\r?\n/)
  const amostra = linhas.slice(0, 20).join('\n')
  const sep = [';', '\t', ','].sort((a, b) => amostra.split(b).length - amostra.split(a).length)[0]
  return linhas.map((l) => {
    const cels: string[] = []
    let atual = ''
    let aspas = false
    for (let i = 0; i < l.length; i++) {
      const ch = l[i]
      if (ch === '"') {
        if (aspas && l[i + 1] === '"') {
          atual += '"'
          i++
        } else aspas = !aspas
      } else if (ch === sep && !aspas) {
        cels.push(atual)
        atual = ''
      } else atual += ch
    }
    cels.push(atual)
    return cels
  })
}

const un = (u: string) =>
  semAcento(u)
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/[^a-z0-9]/g, '')

export interface ResultadoAplicacao {
  banco: BancoCustos
  atualizados: number
  naoEncontrados: string[]
  avisosUnidade: string[]
}

/** Atualiza os preços do banco cujos itens têm código SINAPI. */
export function aplicarSinapi(banco: BancoCustos, itens: Map<string, ItemSinapi>, referencia: string): ResultadoAplicacao {
  let atualizados = 0
  const naoEncontrados: string[] = []
  const avisosUnidade: string[] = []
  const preco = (codigo: string | null | undefined, onde: string, unidadeEsperada: string): number | null => {
    if (!codigo?.trim()) return null
    const it = itens.get(normalizarCodigo(codigo))
    if (!it) {
      naoEncontrados.push(`${codigo} (${onde})`)
      return null
    }
    if (it.unidade && un(it.unidade) !== un(unidadeEsperada))
      avisosUnidade.push(`${onde}: código ${it.codigo} está em "${it.unidade}", o banco usa "${unidadeEsperada}"`)
    atualizados++
    return Math.round(it.preco * 100) / 100
  }
  const b: BancoCustos = {
    ...banco,
    tubos: banco.tubos.map((t) => ({
      ...t,
      fornecimento: preco(t.codigoFornecimento, `fornecimento ${t.materialId} DN${t.diametro}`, 'm') ?? t.fornecimento,
      assentamento: preco(t.codigoAssentamento, `assentamento ${t.materialId} DN${t.diametro}`, 'm') ?? t.assentamento,
    })),
    pvs: banco.pvs.map((p) => ({
      ...p,
      custoBase: preco(p.codigoBase, `base ${p.sigla}`, 'un') ?? p.custoBase,
      custoAcrescimo: preco(p.codigoAcrescimo, `acréscimo ${p.sigla}`, 'm') ?? p.custoAcrescimo,
      custoTampao: preco(p.codigoTampao, `tampão ${p.sigla}`, 'un') ?? p.custoTampao,
    })),
    pavimentos: banco.pavimentos.map((p) => ({
      ...p,
      retirada: preco(p.codigoRetirada, `retirada ${p.nome}`, 'm2') ?? p.retirada,
      recomposicao: preco(p.codigoRecomposicao, `recomposição ${p.nome}`, p.unidadeRecomposicao === 'm3' ? 'm3' : 'm2') ?? p.recomposicao,
    })),
    escoramentos: banco.escoramentos.map((e) => ({ ...e, custo: preco(e.codigo, `escoramento ${e.nome}`, 'm2') ?? e.custo })),
    escavacao: banco.escavacao.map((linha, i) =>
      linha.map((x, j) => ({ ...x, preco: preco(x.codigo, `escavação ${FAIXAS_ESCAVACAO[i]}, largura ${LARGURAS_ESCAVACAO[j]}`, 'm3') ?? x.preco })),
    ),
    reaterro: preco(banco.codigoReaterro, 'reaterro', 'm3') ?? banco.reaterro,
    servicos: Object.fromEntries(
      Object.entries(banco.servicos ?? {}).map(([k, v]) => [k, { ...v, preco: preco(v.codigo, k, k === 'transporte' ? 'm3xkm' : 'm3') ?? v.preco }]),
    ) as BancoCustos['servicos'],
    referenciaSinapi: referencia,
  }
  return { banco: b, atualizados, naoEncontrados, avisosUnidade }
}
