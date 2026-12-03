import { useRef, useState } from 'react'
import { aplicarSinapi, lerCsv, lerTabelaSinapi, type ResultadoAplicacao } from '../engine'
import { useProjeto } from './store'

type Planilha = { nome: string; linhas: (string | number | boolean | Date | null)[][] }

export default function DialogoSinapi({ aoFechar }: { aoFechar: () => void }) {
  const banco = useProjeto((s) => s.projeto.banco)
  const atualizarBanco = useProjeto((s) => s.atualizarBanco)
  const arquivo = useRef<HTMLInputElement>(null)
  const [planilhas, setPlanilhas] = useState<Planilha[] | null>(null)
  const [nomeArq, setNomeArq] = useState('')
  const [uf, setUf] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [lendo, setLendo] = useState(false)
  const [resultado, setResultado] = useState<ResultadoAplicacao | null>(null)

  const leitura = planilhas ? lerTabelaSinapi(planilhas, uf || undefined) : null
  const totalCodigos =
    banco.tubos.filter((t) => t.codigoFornecimento).length +
    banco.tubos.filter((t) => t.codigoAssentamento).length +
    banco.pvs.reduce((s, p) => s + [p.codigoBase, p.codigoAcrescimo, p.codigoTampao].filter(Boolean).length, 0) +
    banco.pavimentos.filter((p) => p.codigoRetirada).length +
    banco.pavimentos.filter((p) => p.codigoRecomposicao).length +
    banco.escoramentos.filter((e) => e.codigo).length +
    banco.escavacao.flat().filter((x) => x.codigo).length +
    Object.values(banco.servicos ?? {}).filter((v) => v.codigo).length +
    (banco.codigoReaterro ? 1 : 0)

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErro(null)
    setResultado(null)
    setLendo(true)
    try {
      let ps: Planilha[]
      if (/\.csv$|\.txt$/i.test(f.name)) ps = [{ nome: f.name, linhas: lerCsv(await f.text()) }]
      else if (/\.xlsx$/i.test(f.name)) {
        const { default: lerXlsx } = await import('read-excel-file/browser')
        ps = (await lerXlsx(f)).map((s) => ({ nome: s.sheet, linhas: s.data as Planilha['linhas'] }))
      } else throw new Error('Formato não suportado. Use .xlsx (ou salve a planilha .xls como .xlsx) ou .csv.')
      const l = lerTabelaSinapi(ps)
      if (!l.itens.size && !l.ufs.length) throw new Error('Não encontrei colunas de código e preço/custo na planilha.')
      setPlanilhas(ps)
      setNomeArq(f.name)
      setUf(l.ufs.includes('SC') ? 'SC' : (l.ufs[0] ?? ''))
    } catch (x) {
      setErro((x as Error).message)
      setPlanilhas(null)
    } finally {
      setLendo(false)
    }
  }

  function aplicar() {
    if (!leitura) return
    const ref = `${nomeArq}${uf ? ` · ${uf}` : ''} · importado em ${new Date().toLocaleDateString('pt-BR')}`
    const r = aplicarSinapi(banco, leitura.itens, ref)
    atualizarBanco(() => r.banco)
    setResultado(r)
  }

  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div className="modal" role="dialog" aria-label="Importar preços SINAPI" onClick={(e) => e.stopPropagation()}>
        <h2>
          Preços SINAPI por código
          <button className="fechar" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </h2>
        <p className="nota">
          1) Informe os códigos SINAPI nos itens de Parâmetros → Custos (colunas “Cód. SINAPI”). 2) Baixe no site da Caixa a planilha de preços do
          mês (insumos e/ou composições sintéticas) e escolha-a aqui. Os preços dos itens com código são substituídos pelos da planilha.
        </p>
        <p className="nota">
          Itens com código no banco: <b>{totalCodigos}</b>
          {banco.referenciaSinapi && <> · última importação: {banco.referenciaSinapi}</>}
        </p>
        <div className="barra-tabela">
          <button className="primario" onClick={() => arquivo.current?.click()} disabled={lendo}>
            {lendo ? 'Lendo…' : planilhas ? 'Escolher outra planilha' : 'Escolher planilha SINAPI (.xlsx ou .csv)'}
          </button>
          {nomeArq && <span className="nota">{nomeArq}</span>}
          <input ref={arquivo} type="file" accept=".xlsx,.csv,.txt" hidden onChange={escolher} />
        </div>
        {erro && <p className="erro-msg">{erro}</p>}

        {leitura && (
          <>
            {leitura.ufs.length > 0 && (
              <label className="linha" style={{ maxWidth: 360 }}>
                <span>Estado (UF) dos preços</span>
                <select value={uf} onChange={(e) => setUf(e.target.value)}>
                  {leitura.ufs.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </label>
            )}
            <p className="nota">
              {leitura.itens.size} itens com preço lidos{leitura.planilhasLidas.length ? ` (${leitura.planilhasLidas.join(', ')})` : ''}.
            </p>
          </>
        )}

        {resultado && (
          <div className="aviso-faixa">
            <b>{resultado.atualizados} preço(s) atualizado(s).</b>
            {resultado.naoEncontrados.length > 0 && <div>Códigos não encontrados na planilha: {resultado.naoEncontrados.join('; ')}</div>}
            {resultado.avisosUnidade.length > 0 && (
              <div>
                Confira as unidades (o preço foi aplicado mesmo assim):
                <ul>
                  {resultado.avisosUnidade.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="acoes rodape">
          <button onClick={aoFechar}>Fechar</button>
          <button className="primario" onClick={aplicar} disabled={!leitura?.itens.size || !totalCodigos}>
            Atualizar preços
          </button>
        </div>
      </div>
    </div>
  )
}
