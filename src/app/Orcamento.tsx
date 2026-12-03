import { useEffect, useState } from 'react'
import { definirCodigoItem, FAIXAS_ESCAVACAO, LARGURAS_ESCAVACAO, type ItemOrcamento } from '../engine'
import { CampoTexto } from './campos'
import { baixarArquivo } from './arquivo'
import { fmt, moeda, useOrcamento } from './resultado'
import { useProjeto } from './store'

function csv(linhas: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 4, useGrouping: false }) : v
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return new Blob(['﻿' + linhas.map((l) => l.map(esc).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
}

type Vista = 'planilha' | 'trechos'
function SeletorVista({ vista, setVista }: { vista: Vista; setVista: (v: Vista) => void }) {
  return (
    <div className="segmentado">
      <button className={vista === 'planilha' ? 'ativo' : ''} onClick={() => setVista('planilha')}>
        Planilha orçamentária
      </button>
      <button className={vista === 'trechos' ? 'ativo' : ''} onClick={() => setVista('trechos')}>
        Quantitativos por trecho
      </button>
    </div>
  )
}

export default function Orcamento() {
  const [vista, setVista] = useState<Vista>('planilha')
  const o = useOrcamento()
  const nome = useProjeto((s) => s.projeto.nome)
  const bdi = useProjeto((s) => s.projeto.banco.bdi)

  if (!o.trechos.length) return <p className="vazio pad">Sem quantitativos: trace e dimensione a rede primeiro.</p>

  return (
    <div className="tabela-wrap">
      <div className="barra-tabela perfil-barra">
        <SeletorVista vista={vista} setVista={setVista} />
      </div>
      <div className="aviso-faixa">
        Preços do banco de custos do projeto (<b>Parâmetros → Custos</b>). Se você ainda não os atualizou, os valores são apenas ilustrativos.
        {o.avisos.map((a) => (
          <div key={a}>⚠ {a}</div>
        ))}
      </div>
      {vista === 'planilha' ? <Planilha nome={nome} bdi={bdi} /> : <PorTrecho nome={nome} />}
    </div>
  )
}

/** Observação do item: texto em várias linhas, gravado ao sair do campo. */
function CampoObs({ valor, editada, aoMudar }: { valor: string; editada: boolean; aoMudar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor)
  useEffect(() => setTexto(valor), [valor])
  return (
    <textarea
      rows={1}
      value={texto}
      aria-label="Observações"
      className={editada ? 'editada' : undefined}
      title={editada ? 'Observação editada. Apague o texto para voltar à observação automática.' : 'Observação automática (clique para editar)'}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => texto !== valor && aoMudar(texto)}
      onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), (e.target as HTMLTextAreaElement).blur())}
    />
  )
}

function Planilha({ nome, bdi }: { nome: string; bdi: number }) {
  const o = useOrcamento()
  const editadas = useProjeto((s) => s.projeto.obsOrcamento)
  const alterar = useProjeto((s) => s.alterar)
  const atualizarBanco = useProjeto((s) => s.atualizarBanco)
  const obs = (i: ItemOrcamento) => editadas?.[i.chave] ?? i.observacao
  const editar = (i: ItemOrcamento, v: string) =>
    alterar((p) => {
      const m = { ...p.obsOrcamento }
      // texto igual ao automático volta a acompanhar as premissas
      if (!v.trim() || v.trim() === i.observacao) delete m[i.chave]
      else m[i.chave] = v.trim()
      return { ...p, obsOrcamento: m }
    })
  const grupos = [...new Set(o.itens.map((i) => i.grupo))]

  function exportar() {
    const l: (string | number)[][] = [['Item', 'Código SINAPI', 'Descrição', 'Quantidade', 'Unidade', 'Custo unitário (R$)', 'Total (R$)', 'Observações']]
    grupos.forEach((g, gi) => {
      l.push([`${gi + 1}`, '', g.toUpperCase(), '', '', '', '', ''])
      o.itens
        .filter((i) => i.grupo === g)
        .forEach((i, k) => l.push([`${gi + 1}.${k + 1}`, i.codigo, i.descricao, i.quantidade, i.unidade, i.custoUnitario, i.total, obs(i)]))
    })
    l.push(['', '', 'CUSTO DIRETO', '', '', '', o.custoDireto], ['', '', `BDI (${bdi}%)`, '', '', '', o.bdi], ['', '', 'TOTAL', '', '', '', o.total])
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
            <th title="Código SINAPI do serviço no banco de custos (editável)">Cód. SINAPI</th>
            <th>Descrição</th>
            <th>Quant.</th>
            <th>Un.</th>
            <th>Custo unit.</th>
            <th>Total</th>
            <th>Observações</th>
          </tr>
        </thead>
        <tbody>
          {grupos.map((g, gi) => {
            const itens = o.itens.filter((i) => i.grupo === g)
            return [
              <tr key={g} className="linha-grupo">
                <td>{gi + 1}</td>
                <td colSpan={5}>{g}</td>
                <td>{moeda(itens.reduce((s, i) => s + i.total, 0))}</td>
                <td />
              </tr>,
              ...itens.map((i, k) => (
                <tr key={`${g}${k}`}>
                  <td>
                    {gi + 1}.{k + 1}
                  </td>
                  <td className="codigo">
                    <CampoTexto
                      valor={i.codigo}
                      rotulo={`Código SINAPI: ${i.descricao}`}
                      aoMudar={(v) => atualizarBanco((b) => definirCodigoItem(b, i.chave, v))}
                    />
                  </td>
                  <td className="desc">{i.descricao}</td>
                  <td>{fmt(i.quantidade)}</td>
                  <td className="un">{i.unidade}</td>
                  <td>{moeda(i.custoUnitario)}</td>
                  <td>{moeda(i.total)}</td>
                  <td className="obs">
                    <CampoObs valor={obs(i)} editada={editadas?.[i.chave] != null} aoMudar={(v) => editar(i, v)} />
                  </td>
                </tr>
              )),
            ]
          })}
          <tr className="soma">
            <td />
            <td colSpan={5}>Custo direto</td>
            <td>{moeda(o.custoDireto)}</td>
            <td />
          </tr>
          <tr className="soma">
            <td />
            <td colSpan={5}>BDI ({fmt(bdi, 1)}%)</td>
            <td>{moeda(o.bdi)}</td>
            <td />
          </tr>
          <tr className="soma total">
            <td />
            <td colSpan={5}>Total</td>
            <td>{moeda(o.total)}</td>
            <td />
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
        'Faixa SINAPI de profundidade média',
        'Faixa SINAPI de largura',
        'Escavação total (m³)',
        'Extensão real do tubo (m)',
        'Leito (m³)',
        'Envoltória lateral (m³)',
        'Envoltória superior (m³)',
        'Reaterro final (m³)',
        'Sub-base (m³)',
        'Base (m³)',
        'Material selecionado importado (m³)',
        'Material de reaterro importado (m³)',
        'Bota-fora empolado (m³)',
        'Transporte (m³×km)',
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
        FAIXAS_ESCAVACAO[q.faixaEscavacao],
        LARGURAS_ESCAVACAO[q.faixaLargura],
        q.escavacao,
        q.extensaoReal,
        q.leito,
        q.envoltoriaLateral,
        q.envoltoriaSuperior,
        q.reaterro,
        q.subBase,
        q.base,
        q.materialSelecionado,
        q.materialReaterro,
        q.botaFora,
        q.botaFora * (banco.premissas?.dmt ?? 0),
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
            <th title="Leito, envoltória lateral e envoltória superior">Leito + envoltória (m³)</th>
            <th>Reaterro final (m³)</th>
            <th>Base + sub-base (m³)</th>
            <th title="Volume empolado">Bota-fora (m³)</th>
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
                <td className="calc">{fmt(q.leito + q.envoltoriaLateral + q.envoltoriaSuperior)}</td>
                <td className="calc">{fmt(q.reaterro)}</td>
                <td className="calc">{fmt(q.base + q.subBase)}</td>
                <td className="calc">{fmt(q.botaFora)}</td>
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
