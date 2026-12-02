import { useState } from 'react'
import { NOMES_ESCORAMENTO, NOMES_SOLO, TEXTO_CRITERIO, type CriterioBotaFora, type TipoSolo } from '../engine'
import { baixarArquivo } from './arquivo'
import { dxfEscavacao } from './exportarDxf'
import { fmt, usePlanoEscavacao } from './resultado'
import { useProjeto } from './store'

const SOLOS = Object.entries(NOMES_SOLO) as [TipoSolo, string][]

export default function Escavacao() {
  const projeto = useProjeto((s) => s.projeto)
  const { atualizarBanco, atualizarTrecho, setSelecao } = useProjeto()
  const plano = usePlanoEscavacao()
  const { banco } = projeto
  const [escala, setEscala] = useState(500)
  const nomeT = (id: string) => projeto.rede.trechos.find((t) => t.id === id)?.nome ?? id
  const trecho = (id: string) => projeto.rede.trechos.find((t) => t.id === id)!

  function exportar() {
    baixarArquivo(
      `${projeto.nome || 'projeto'} - planta de escavação.dxf`,
      dxfEscavacao(projeto, plano, {
        escala,
        titulo: `PLANTA DE ESCAVAÇÃO - ${projeto.nome}`,
        criterioTexto: TEXTO_CRITERIO[banco.criterioBotaFora],
        ruas: true,
      }),
    )
  }

  if (!plano.length) return <p className="vazio pad">Sem trechos calculados: trace a rede e informe as cotas do terreno.</p>

  return (
    <div className="tabela-wrap">
      <div className="grade-campos" style={{ marginBottom: 10 }}>
        <label className="linha">
          <span>Solo predominante</span>
          <select value={banco.soloPadrao} onChange={(e) => atualizarBanco((b) => ({ ...b, soloPadrao: e.target.value as TipoSolo }))}>
            {SOLOS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="linha">
          <span>Material escavado</span>
          <select
            value={banco.criterioBotaFora}
            onChange={(e) => atualizarBanco((b) => ({ ...b, criterioBotaFora: e.target.value as CriterioBotaFora }))}
          >
            <option value="nbr17015">NBR 17015 / NR-18: h/2, mínimo 1,00 m</option>
            <option value="corsan">CORSAN: h, mínimo 1,00 m</option>
          </select>
        </label>
        <label className="linha">
          <span>Larguras no orçamento</span>
          <select
            value={banco.criterioVala}
            onChange={(e) => atualizarBanco((b) => ({ ...b, criterioVala: e.target.value as 'nbr17015' | 'corsan' | 'manual' }))}
          >
            <option value="nbr17015">NBR 17015 (Tabela B.1)</option>
            <option value="corsan">Tabela CORSAN</option>
            <option value="manual">Tabelas por material</option>
          </select>
        </label>
      </div>
      <div className="aviso-faixa">
        <b>Critérios.</b> Largura de vala e escoramento pela tabela de solos da CORSAN (Caderno de Encargos, Cap. 04), conforme diâmetro,
        profundidade máxima da vala no trecho e tipo de solo. A NR-18 exige estabilidade garantida (escoramento ou talude) em escavações com
        mais de 1,25 m. {TEXTO_CRITERIO[banco.criterioBotaFora]} (h = profundidade máxima da vala no trecho).
        {banco.criterioVala !== 'corsan' && (
          <div>
            O orçamento está usando as tabelas por material; escolha “Tabela CORSAN” acima para que as quantidades sigam esta planta.
          </div>
        )}
      </div>
      <div className="barra-tabela">
        <label>
          Escala 1:{' '}
          <select value={escala} onChange={(e) => setEscala(Number(e.target.value))} aria-label="Escala">
            {[250, 500, 1000, 2000].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button className="primario" onClick={exportar}>
          Exportar planta de escavação (DXF)
        </button>
      </div>
      <table className="tabela quant">
        <thead>
          <tr>
            <th>Trecho</th>
            <th>DN</th>
            <th>Ext. (m)</th>
            <th>Solo</th>
            <th>Prof. vala mont/jus (m)</th>
            <th>Escoramento</th>
            <th>Largura vala (m)</th>
            <th>Largura pavimento (m)</th>
            <th>Material a mais de (m)</th>
            <th>Volume (m³)</th>
          </tr>
        </thead>
        <tbody>
          {plano.map((v) => (
            <tr key={v.trechoId}>
              <td className="calc link" onClick={() => setSelecao({ tipo: 'trecho', id: v.trechoId })}>
                {nomeT(v.trechoId)}
                {v.existente ? ' (exist.)' : ''}
              </td>
              <td className="calc">{v.diametro}</td>
              <td className="calc">{fmt(v.extensao)}</td>
              <td>
                <select
                  aria-label="Solo do trecho"
                  value={trecho(v.trechoId).tipoSolo ?? ''}
                  onChange={(e) => atualizarTrecho(v.trechoId, { tipoSolo: (e.target.value || null) as TipoSolo | null })}
                >
                  <option value="">Padrão ({NOMES_SOLO[banco.soloPadrao]})</option>
                  {SOLOS.map(([s, t]) => (
                    <option key={s} value={s}>
                      {t}
                    </option>
                  ))}
                </select>
              </td>
              <td className="calc">
                {fmt(v.profMontante)} / {fmt(v.profJusante)}
              </td>
              <td className="calc">{NOMES_ESCORAMENTO[v.escoramento]}</td>
              <td className="calc">{fmt(v.larguraVala)}</td>
              <td className="calc">{fmt(v.larguraPavimento)}</td>
              <td className="calc">{fmt(v.distanciaBotaFora)}</td>
              <td className="calc">{fmt(v.volume)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
