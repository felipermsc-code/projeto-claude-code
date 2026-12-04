import { useState } from 'react'
import { CampoNumero } from './campos'
import { useProjeto } from './store'

/** Resumo da base topográfica e ações de cálculo de cotas (canto do mapa). */
export default function PainelBase({ mostrar, aoMostrar }: { mostrar: boolean; aoMostrar: (v: boolean) => void }) {
  const base = useProjeto((s) => s.projeto.base)
  const nos = useProjeto((s) => s.projeto.rede.nos)
  const { calcularCotas, removerBase, setMensagem, alterar } = useProjeto()
  const [aberto, setAberto] = useState(false)
  if (!base) return null
  const pendentes = nos.filter((n) => n.cotaTerreno == null).length

  function calcular(quais: 'pendentes' | 'automaticas' | 'todas') {
    const r = calcularCotas(quais)
    setMensagem(
      r.calculadas + r.falhas === 0
        ? 'Nenhum PV para calcular.'
        : `${r.calculadas} cota(s) calculada(s)${r.falhas ? ` · ${r.falhas} PV(s) fora da área das curvas de nível: digite a cota ou use "Cotas por satélite"` : ''}.`,
    )
  }

  return (
    <div className="painel-base">
      <button className="titulo" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        Base topográfica {aberto ? '▾' : '▸'}
      </button>
      {aberto && (
        <div className="conteudo">
          <div className="nota">
            {base.curvas.length} curvas · {base.ruas.length} ruas · {base.pontos.length} pontos
          </div>
          <label className="linha">
            <span>Raio de busca (m)</span>
            <CampoNumero
              valor={base.raioBusca}
              aoMudar={(v) => v != null && v > 0 && alterar((p) => (p.base ? { ...p, base: { ...p.base, raioBusca: v } } : p))}
            />
          </label>
          <label className="radio">
            <input type="checkbox" checked={mostrar} onChange={(e) => aoMostrar(e.target.checked)} /> Mostrar no mapa
          </label>
          <button onClick={() => calcular('pendentes')} disabled={!pendentes}>
            Calcular cotas pendentes{pendentes ? ` (${pendentes})` : ''}
          </button>
          <button onClick={() => calcular('automaticas')} title="Recalcula todas as cotas que não foram digitadas à mão">
            Recalcular cotas automáticas
          </button>
          <button onClick={() => confirm('Recalcular TODAS as cotas, inclusive as digitadas à mão?') && calcular('todas')}>Recalcular todas</button>
          <button className="perigo" onClick={() => confirm('Remover a base topográfica do projeto? As cotas já calculadas são mantidas.') && removerBase()}>
            Remover base
          </button>
        </div>
      )}
    </div>
  )
}
