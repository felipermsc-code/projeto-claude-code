import { useState } from 'react'
import { FAIXAS_ESCAVACAO } from '../engine'
import { baixarArquivo } from './arquivo'
import BancoCustosView from './BancoCustos'
import { fmt, moeda, useOrcamento } from './resultado'
import { useProjeto } from './store'

function csv(linhas: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 4, useGrouping: false }) : v
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return new Blob(['﻿' + linhas.map((l) => l.map(esc).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
}

type Vista = 'planilha' | 'trechos' | 'banco'
function SeletorVista({ vista, setVista }: { vista: Vista; setVista: (v: Vista) => void }) {
  return (
    <div className="segmentado">
      <button className={vista === 'planilha' ? 'ativo' : ''} onClick={() => setVista('planilha')}>
        Planilha orçamentária
      </button>
      <button className={vista === 'trechos' ? 'ativo' : ''} onClick={() => setVista('trechos')}>
        Quantitativos por trecho
      </button>
      <button className={vista === 'banco' ? 'ativo' : ''} onClick={() => setVista('banco')}>
        Preços e materiais
      </button>
    </div>
  )
}

export default function Orcamento() {
  const [vista, setVista] = useState<'planilha' | 'trechos' | 'banco'>('planilha')
  const o = useOrcamento()
  const nome = useProjeto((s) => s.projeto.nome)
  const bdi = useProjeto((s) => s.projeto.banco.bdi)

  if (vista === 'banco')
    return (
      <div className="orc-banco">
        <div className="barra-tabela perfil-barra pad-barra">
          <SeletorVista vista={vista} setVista={setVista} />
        </div>
        <BancoCustosView />
      </div>
    )
  if (!o.trechos.length) return <p className="vazio pad">Sem quantitativos: trace e dimensione a rede primeiro.</p>

  return (
    <div className="tabela-wrap">
      <div className="barra-tabela perfil-barra">
        <SeletorVista vista={vista} setVista={setVista} />
      </div>
      <div className="aviso-faixa">
        Preços vindos do <b>banco de custos</b> do projeto. Se você ainda não os atualizou, os valores são apenas ilustrativos.
        {o.avisos.map((a) => (
          <div key={a}>⚠ {a}</div>
        ))}
      </div>
      {vista === 'planilha' ? <Planilha nome={nome} bdi={bdi} /> : <PorTrecho nome={nome} />}
    </div>
  )
}

function Planilha({ nome, bdi }: { nome: string; bdi: number }) {
  const o = useOrcamento()
  const grupos = [...new Set(o.itens.map((i) => i.grupo))]

  function exportar() {
    const l: (string | number)[][] = [['Item', 'Descrição', 'Quantidade', 'Unidade', 'Custo unitário (R$)', 'Total (R$)']]
    grupos.forEach((g, gi) => {
      l.push([`${gi + 1}`, g.toUpperCase(), '', '', '', ''])
      o.itens
        .filter((i) => i.grupo === g)
        .forEach((i, k) => l.push([`${gi + 1}.${k + 1}`, i.descricao, i.quantidade, i.unidade, i.custoUnitario, i.total]))
    })
    l.push(['', 'CUSTO DIRETO', '', '', '', o.custoDireto], ['', `BDI (${bdi}%)`, '', '', '', o.bdi], ['', 'TOTAL', '', '', '', o.total])
    baixarArquivo(`${nome || 'projeto'} - orçamento.csv`, csv(l))
  }

  return (
    <>
      <div className="barra-tabela">
        <button onClick={exportar}>Exportar para Excel (CSV)</button>
      </div>
      <table className="tabela orcamento">
        <thead>
          <tr>
            <th>Item</th>
            <th>Descrição</th>
            <th>Quant.</th>
            <th>Un.</th>
            <th>Custo unit.</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {grupos.map((g, gi) => {
            const itens = o.itens.filter((i) => i.grupo === g)
            return [
              <tr key={g} className="linha-grupo">
                <td>{gi + 1}</td>
                <td colSpan={4}>{g}</td>
                <td>{moeda(itens.reduce((s, i) => s + i.total, 0))}</td>
              </tr>,
              ...itens.map((i, k) => (
                <tr key={`${g}${k}`}>
                  <td>
                    {gi + 1}.{k + 1}
                  </td>
                  <td className="desc">{i.descricao}</td>
                  <td>{fmt(i.quantidade)}</td>
                  <td className="un">{i.unidade}</td>
                  <td>{moeda(i.custoUnitario)}</td>
                  <td>{moeda(i.total)}</td>
                </tr>
              )),
            ]
          })}
          <tr className="soma">
            <td />
            <td colSpan={4}>Custo direto</td>
            <td>{moeda(o.custoDireto)}</td>
          </tr>
          <tr className="soma">
            <td />
            <td colSpan={4}>BDI ({fmt(bdi, 1)}%)</td>
            <td>{moeda(o.bdi)}</td>
          </tr>
          <tr className="soma total">
            <td />
            <td colSpan={4}>Total</td>
            <td>{moeda(o.total)}</td>
          </tr>
        </tbody>
      </table>
    </>
  )
}

function PorTrecho({ nome }: { nome: string }) {
  const o = useOrcamento()
  const projeto = useProjeto((s) => s.projeto)
  const atualizarTrecho = useProjeto((s) => s.atualizarTrecho)
  const setSelecao = useProjeto((s) => s.setSelecao)
  const trechos = new Map(projeto.rede.trechos.map((t) => [t.id, t]))
  const { banco } = projeto
  const nomeEsc = (id: string) => banco.escoramentos.find((e) => e.id === id)?.nome ?? id
  const nomePav = (id: string) => banco.pavimentos.find((p) => p.id === id)?.nome ?? id

  function exportar() {
    const l: (string | number)[][] = [
      [
        'Trecho',
        'DN (mm)',
        'Extensão (m)',
        'Prof. vala mont. (m)',
        'Prof. vala jus. (m)',
        'Largura vala (m)',
        ...FAIXAS_ESCAVACAO.map((f) => `Escavação ${f} (m³)`),
        'Escavação total (m³)',
        'Reaterro (m³)',
        'Escoramento',
        'Área escoramento (m²)',
        'Pavimento',
        'Área pavimento (m²)',
        'Custo sem PVs (R$)',
      ],
      ...o.trechos.map((q) => [
        trechos.get(q.trechoId)?.nome ?? q.trechoId,
        q.diametro,
        q.extensao,
        q.profValaMontante,
        q.profValaJusante,
        q.larguraVala,
        ...q.escavacaoFaixas,
        q.escavacao,
        q.reaterro,
        nomeEsc(q.escoramentoId),
        q.areaEscoramento,
        nomePav(q.pavimentoId),
        q.areaPavimento,
        q.custoDireto,
      ]),
    ]
    baixarArquivo(`${nome || 'projeto'} - quantitativos.csv`, csv(l))
  }

  return (
    <>
      <div className="barra-tabela">
        <button onClick={exportar}>Exportar para Excel (CSV)</button>
      </div>
      <table className="tabela quant">
        <thead>
          <tr>
            <th>Trecho</th>
            <th>DN</th>
            <th>Ext. (m)</th>
            <th>Prof. vala mont/jus (m)</th>
            <th>Larg. vala (m)</th>
            <th>Escavação (m³)</th>
            <th>Reaterro (m³)</th>
            <th>Compactado</th>
            <th>Escoramento</th>
            <th>Área escor. (m²)</th>
            <th>Pavimento</th>
            <th>Área pav. (m²)</th>
            <th>Custo sem PVs</th>
          </tr>
        </thead>
        <tbody>
          {o.trechos.map((q) => {
            const t = trechos.get(q.trechoId)!
            return (
              <tr key={q.trechoId}>
                <td className="calc link" onClick={() => setSelecao({ tipo: 'trecho', id: t.id })}>
                  {t.nome}
                </td>
                <td className="calc">{q.diametro}</td>
                <td className="calc">{fmt(q.extensao)}</td>
                <td className="calc">
                  {fmt(q.profValaMontante)} / {fmt(q.profValaJusante)}
                </td>
                <td className="calc">{fmt(q.larguraVala)}</td>
                <td className="calc">{fmt(q.escavacao)}</td>
                <td className="calc">{fmt(q.reaterro)}</td>
                <td>
                  <select
                    aria-label="Reaterro compactado"
                    value={t.aterroCompactado == null ? '' : t.aterroCompactado ? 's' : 'n'}
                    onChange={(e) => atualizarTrecho(t.id, { aterroCompactado: e.target.value === '' ? null : e.target.value === 's' })}
                  >
                    <option value="">Padrão ({banco.aterroCompactadoPadrao ? 'sim' : 'não'})</option>
                    <option value="s">Sim</option>
                    <option value="n">Não</option>
                  </select>
                </td>
                <td>
                  <select
                    aria-label="Escoramento"
                    value={t.escoramentoId ?? ''}
                    onChange={(e) => atualizarTrecho(t.id, { escoramentoId: e.target.value || null })}
                  >
                    <option value="">
                      {banco.escoramentoAutomatico ? 'Auto' : 'Padrão'}: {nomeEsc(q.escoramentoId)}
                    </option>
                    {banco.escoramentos.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nome}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="calc">{fmt(q.areaEscoramento)}</td>
                <td>
                  <select aria-label="Pavimento" value={t.pavimentoId ?? ''} onChange={(e) => atualizarTrecho(t.id, { pavimentoId: e.target.value || null })}>
                    <option value="">Padrão: {nomePav(banco.pavimentoPadraoId)}</option>
                    {banco.pavimentos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="calc">{fmt(q.areaPavimento)}</td>
                <td className="calc">{moeda(q.custoDireto)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
