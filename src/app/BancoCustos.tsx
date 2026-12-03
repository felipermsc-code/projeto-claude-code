import { useRef, useState } from 'react'
import {
  BANCO_PADRAO,
  FAIXAS_ESCAVACAO,
  MATERIAIS_PADRAO,
  type BancoCustos,
  type ClasseEscoramento,
  type Escoramento,
  type Material,
  type Pavimento,
  type PrecoTubo,
  type TabelaVala,
  type TipoPV,
} from '../engine'
import { baixarArquivo } from './arquivo'
import { CampoNumero, CampoTexto as CampoTextoSimples } from './campos'
import DialogoSinapi from './DialogoSinapi'
import { useProjeto } from './store'
import TabelaEditavel from './TabelaEditavel'

const CLASSES: [ClasseEscoramento, string][] = [
  ['sem', 'Sem escoramento / pontalete'],
  ['descontinuo', 'Descontínuo / contínuo'],
  ['especial', 'Especial'],
  ['metalico', 'Metálico-madeira'],
]
const TABELAS: [TabelaVala, string][] = [
  ['pvc', 'PVC'],
  ['ceramico', 'Cerâmico'],
  ['concreto', 'Concreto'],
]

const idNovo = (prefixo: string) => `${prefixo}${Date.now().toString(36)}`

/** Linhas de preço de tubos: uma por material × diâmetro cadastrado. */
function linhasTubos(materiais: Material[], tubos: PrecoTubo[]): PrecoTubo[] {
  return materiais.flatMap((m) =>
    m.diametros.map(
      (d) => tubos.find((t) => t.materialId === m.id && t.diametro === d) ?? { materialId: m.id, diametro: d, fornecimento: 0, assentamento: 0 },
    ),
  )
}

/** Editor do banco: `materiais` (tubos para o cálculo) ou `custos` (preços, BDI, SINAPI). */
export default function BancoCustosView({ parte }: { parte: 'materiais' | 'custos' }) {
  const banco = useProjeto((s) => s.projeto.banco)
  const materiais = useProjeto((s) => s.projeto.materiais)
  const atualizarBanco = useProjeto((s) => s.atualizarBanco)
  const atualizarMateriais = useProjeto((s) => s.atualizarMateriais)
  const alterar = useProjeto((s) => s.alterar)
  const setMensagem = useProjeto((s) => s.setMensagem)
  const arquivo = useRef<HTMLInputElement>(null)
  const [sinapi, setSinapi] = useState(false)
  const set = <K extends keyof BancoCustos>(k: K, v: BancoCustos[K]) => atualizarBanco((b) => ({ ...b, [k]: v }))
  const nomeMat = (id: string) => materiais.find((m) => m.id === id)?.nome ?? id

  function exportar() {
    const dados = { tipo: 'banco-custos-rede-esgoto', versao: 1, materiais, banco }
    baixarArquivo('banco de custos.json', new Blob([JSON.stringify(dados, null, 1)], { type: 'application/json' }))
  }
  async function importar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const d = JSON.parse(await f.text())
      if (d.tipo !== 'banco-custos-rede-esgoto' || !d.banco) throw new Error()
      alterar((p) => ({ ...p, banco: { ...BANCO_PADRAO, ...d.banco }, materiais: d.materiais?.length ? d.materiais : p.materiais }))
      setMensagem('Banco de custos importado.')
    } catch {
      setMensagem('Arquivo inválido: não é um banco de custos exportado por este programa.')
    }
  }

  if (parte === 'materiais')
    return (
      <div className="banco">
        <p className="nota">
          Materiais usados no cálculo hidráulico (n de Manning, rugosidade k) e diâmetros comerciais disponíveis. Os preços de cada diâmetro ficam na aba Custos.
        </p>
      <section>
          <h3>Materiais dos tubos</h3>
          <TabelaEditavel<Material>
            linhas={materiais}
            chave={(m) => m.id}
            aoMudar={(novas) => atualizarMateriais(() => novas)}
            aoRemover={
              materiais.length > 1
                ? (i) => confirm(`Remover o material ${materiais[i].nome} e seus diâmetros?`) && atualizarMateriais((ms) => ms.filter((_, j) => j !== i))
                : undefined
            }
            colunas={[
              { titulo: 'Material', tipo: 'texto', largura: 220, get: (m) => m.nome, set: (m, v) => ({ ...m, nome: v }) },
              { titulo: 'n Manning', tipo: 'numero', get: (m) => m.n, set: (m, v) => ({ ...m, n: v }) },
              { titulo: 'k (mm)', tipo: 'numero', get: (m) => m.kMm, set: (m, v) => ({ ...m, kMm: v }) },
              { titulo: 'Tabela de vala', tipo: 'select', opcoes: TABELAS, get: (m) => m.tabelaVala ?? 'pvc', set: (m, v) => ({ ...m, tabelaVala: v as TabelaVala }) },
              {
                titulo: 'Diâmetros disponíveis (mm)',
                tipo: 'texto',
                largura: 280,
                get: (m) => m.diametros.join(', '),
                set: (m, v) => {
                  const ds = [...new Set(v.split(/[;,\s]+/).map(Number).filter((d) => d > 0))].sort((a, b) => a - b)
                  return ds.length ? { ...m, diametros: ds } : m
                },
              },
            ]}
          />
          <button
            className="adicionar"
            onClick={() => atualizarMateriais((ms) => [...ms, { id: idNovo('m'), nome: 'Novo material', n: 0.013, kMm: 1, diametros: [150, 200], tabelaVala: 'pvc' }])}
          >
            + Material
          </button>
        </section>

      </div>
    )

  return (
    <div className="banco">
      <div className="aviso-faixa">
        {banco.referenciaSinapi && (
          <>
            Preços com código atualizados pelo SINAPI: <b>{banco.referenciaSinapi}</b>.{' '}
          </>
        )}
        Os preços iniciais são <b>apenas ilustrativos</b>. Substitua-os pelos da sua tabela de referência (por exemplo, SINAPI) — dá para colar
        colunas inteiras do Excel. Exporte o banco para reutilizá-lo em outros projetos.
      </div>
      <div className="barra-tabela">
        <button className="primario" onClick={() => setSinapi(true)}>
          Preços SINAPI por código…
        </button>
        <button onClick={exportar}>Exportar banco</button>
        <button onClick={() => arquivo.current?.click()}>Importar banco</button>
        <input ref={arquivo} type="file" accept=".json" hidden onChange={importar} />
        <button
          onClick={() =>
            confirm('Restaurar materiais e banco de custos aos valores iniciais?') &&
            alterar((p) => ({ ...p, banco: structuredClone(BANCO_PADRAO), materiais: structuredClone(MATERIAIS_PADRAO) }))
          }
        >
          Restaurar padrão
        </button>
      </div>

      <section>
        <h3>Gerais</h3>
        <div className="grade-campos">
          {FAIXAS_ESCAVACAO.map((f, i) => (
            <label className="linha" key={`c${f}`}>
              <span>Cód. SINAPI escavação {f}</span>
              <CampoTextoSimples
                valor={banco.codigosEscavacao?.[i] ?? ''}
                aoMudar={(v) => set('codigosEscavacao', [0, 1, 2, 3].map((j) => (j === i ? v || null : (banco.codigosEscavacao?.[j] ?? null))))}
              />
            </label>
          ))}
          <label className="linha">
            <span>Cód. SINAPI reaterro</span>
            <CampoTextoSimples valor={banco.codigoReaterro ?? ''} aoMudar={(v) => set('codigoReaterro', v || null)} />
          </label>
          {FAIXAS_ESCAVACAO.map((f, i) => (
            <label className="linha" key={f}>
              <span>Escavação {f} (R$/m³)</span>
              <CampoNumero
                valor={banco.escavacao[i]}
                casas={2}
                aoMudar={(v) => v != null && set('escavacao', banco.escavacao.map((x, j) => (j === i ? v : x)) as BancoCustos['escavacao'])}
              />
            </label>
          ))}
          <label className="linha">
            <span>Reaterro (R$/m³)</span>
            <CampoNumero valor={banco.reaterro} casas={2} aoMudar={(v) => v != null && set('reaterro', v)} />
          </label>
          <label className="linha">
            <span>BDI (%)</span>
            <CampoNumero valor={banco.bdi} aoMudar={(v) => v != null && set('bdi', v)} />
          </label>
          <label className="linha">
            <span>Pavimento padrão</span>
            <select value={banco.pavimentoPadraoId} onChange={(e) => set('pavimentoPadraoId', e.target.value)}>
              {banco.pavimentos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="linha">
            <span>Escoramento</span>
            <select
              value={banco.escoramentoAutomatico ? '' : banco.escoramentoPadraoId}
              onChange={(e) =>
                atualizarBanco((b) => ({ ...b, escoramentoAutomatico: !e.target.value, escoramentoPadraoId: e.target.value || b.escoramentoPadraoId }))
              }
            >
              <option value="">Automático pela profundidade</option>
              {banco.escoramentos.map((e) => (
                <option key={e.id} value={e.id}>
                  Sempre {e.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="linha">
            <span>Reaterro compactado (padrão)</span>
            <select value={banco.aterroCompactadoPadrao ? 's' : 'n'} onChange={(e) => set('aterroCompactadoPadrao', e.target.value === 's')}>
              <option value="n">Não</option>
              <option value="s">Sim (+30% de empolamento)</option>
            </select>
          </label>
        </div>
      </section>

      <section>
        <h3>Tubos</h3>
        <TabelaEditavel<PrecoTubo>
          linhas={linhasTubos(materiais, banco.tubos)}
          chave={(t) => `${t.materialId}|${t.diametro}`}
          aoMudar={(novas) => set('tubos', novas)}
          colunas={[
            { titulo: 'Material', tipo: 'fixo', get: (t) => nomeMat(t.materialId) },
            { titulo: 'DN (mm)', tipo: 'fixo', get: (t) => String(t.diametro) },
            { titulo: 'Cód. SINAPI forn.', tipo: 'texto', get: (t) => t.codigoFornecimento ?? '', set: (t, v) => ({ ...t, codigoFornecimento: v.trim() || null }) },
            { titulo: 'Fornecimento (R$/m)', tipo: 'numero', casas: 2, get: (t) => t.fornecimento, set: (t, v) => ({ ...t, fornecimento: v }) },
            { titulo: 'Cód. SINAPI assent.', tipo: 'texto', get: (t) => t.codigoAssentamento ?? '', set: (t, v) => ({ ...t, codigoAssentamento: v.trim() || null }) },
            { titulo: 'Assentamento (R$/m)', tipo: 'numero', casas: 2, get: (t) => t.assentamento, set: (t, v) => ({ ...t, assentamento: v }) },
            { titulo: 'Largura mín. de vala (m)', tipo: 'numero', casas: 2, get: (t) => t.larguraMinima ?? null, set: (t, v) => ({ ...t, larguraMinima: v || null }) },
          ]}
        />
      </section>

      <section>
        <h3>Poços de visita e similares</h3>
        <TabelaEditavel<TipoPV>
          linhas={banco.pvs}
          chave={(_, i) => String(i)}
          aoMudar={(novas) => set('pvs', novas)}
          aoRemover={(i) => set('pvs', banco.pvs.filter((_, j) => j !== i))}
          colunas={[
            { titulo: 'Sigla', tipo: 'texto', get: (p) => p.sigla, set: (p, v) => ({ ...p, sigla: v.toUpperCase() }) },
            { titulo: 'Descrição', tipo: 'texto', largura: 240, get: (p) => p.descricao, set: (p, v) => ({ ...p, descricao: v }) },
            { titulo: 'Cód. SINAPI', tipo: 'texto', get: (x) => x.codigo ?? '', set: (x, v) => ({ ...x, codigo: v.trim() || null }) },
            { titulo: 'Custo (R$ por m de profundidade)', tipo: 'numero', casas: 2, get: (p) => p.custoPorMetro, set: (p, v) => ({ ...p, custoPorMetro: v }) },
          ]}
        />
        <button className="adicionar" onClick={() => set('pvs', [...banco.pvs, { sigla: 'NOVO', descricao: 'Novo tipo', custoPorMetro: 0 }])}>
          + Tipo de PV
        </button>
      </section>

      <section>
        <h3>Pavimentos</h3>
        <TabelaEditavel<Pavimento>
          linhas={banco.pavimentos}
          chave={(p) => p.id}
          aoMudar={(novas) => set('pavimentos', novas)}
          aoRemover={banco.pavimentos.length > 1 ? (i) => set('pavimentos', banco.pavimentos.filter((_, j) => j !== i)) : undefined}
          colunas={[
            { titulo: 'Pavimento', tipo: 'texto', largura: 220, get: (p) => p.nome, set: (p, v) => ({ ...p, nome: v }) },
            { titulo: 'Cód. SINAPI retirada', tipo: 'texto', get: (p) => p.codigoRetirada ?? '', set: (p, v) => ({ ...p, codigoRetirada: v.trim() || null }) },
            { titulo: 'Retirada (R$/m²)', tipo: 'numero', casas: 2, get: (p) => p.retirada, set: (p, v) => ({ ...p, retirada: v }) },
            { titulo: 'Cód. SINAPI recomp.', tipo: 'texto', get: (p) => p.codigoRecomposicao ?? '', set: (p, v) => ({ ...p, codigoRecomposicao: v.trim() || null }) },
            { titulo: 'Recomposição (R$/m²)', tipo: 'numero', casas: 2, get: (p) => p.recomposicao, set: (p, v) => ({ ...p, recomposicao: v }) },
          ]}
        />
        <button className="adicionar" onClick={() => set('pavimentos', [...banco.pavimentos, { id: idNovo('p'), nome: 'Novo pavimento', retirada: 0, recomposicao: 0 }])}>
          + Pavimento
        </button>
      </section>

      <section>
        <h3>Escoramentos</h3>
        <p className="nota">No modo automático, cada trecho recebe o primeiro escoramento da lista cuja faixa contém a profundidade máxima da vala.</p>
        <TabelaEditavel<Escoramento>
          linhas={banco.escoramentos}
          chave={(e) => e.id}
          aoMudar={(novas) => set('escoramentos', novas)}
          aoRemover={banco.escoramentos.length > 1 ? (i) => set('escoramentos', banco.escoramentos.filter((_, j) => j !== i)) : undefined}
          colunas={[
            { titulo: 'Escoramento', tipo: 'texto', largura: 200, get: (e) => e.nome, set: (e, v) => ({ ...e, nome: v }) },
            { titulo: 'Coluna da tabela de vala', tipo: 'select', opcoes: CLASSES, get: (e) => e.classe, set: (e, v) => ({ ...e, classe: v as ClasseEscoramento }) },
            { titulo: 'Prof. mínima (m)', tipo: 'numero', get: (e) => e.profMin, set: (e, v) => ({ ...e, profMin: v }) },
            { titulo: 'Prof. máxima (m)', tipo: 'numero', get: (e) => e.profMax, set: (e, v) => ({ ...e, profMax: v }) },
            { titulo: 'Cód. SINAPI', tipo: 'texto', get: (x) => x.codigo ?? '', set: (x, v) => ({ ...x, codigo: v.trim() || null }) },
            { titulo: 'Custo (R$/m² de parede)', tipo: 'numero', casas: 2, get: (e) => e.custo, set: (e, v) => ({ ...e, custo: v }) },
          ]}
        />
        <button
          className="adicionar"
          onClick={() => set('escoramentos', [...banco.escoramentos, { id: idNovo('e'), nome: 'Novo escoramento', classe: 'descontinuo', profMin: 0, profMax: 0, custo: 0 }])}
        >
          + Escoramento
        </button>
      </section>
      {sinapi && <DialogoSinapi aoFechar={() => setSinapi(false)} />}
    </div>
  )
}
