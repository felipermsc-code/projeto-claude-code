import { useMemo, useState } from 'react'
import { desenharPlanta } from './plantas'
import { useResultado } from './resultado'
import { useProjeto } from './store'
import { BotoesExportar, VisualizadorDesenho } from './VisualizadorDesenho'

/** Aba "Planta da rede": planta baixa do traçado com PVs e trechos, exportável. */
export default function PlantaRede() {
  const projeto = useProjeto((s) => s.projeto)
  const res = useResultado()
  const moverRotulo = useProjeto((s) => s.moverRotulo)
  const base = projeto.base
  const [escala, setEscala] = useState(1000)
  const [curvas, setCurvas] = useState(!!base?.curvas.length)
  const [ruas, setRuas] = useState(!!base?.ruas.length)
  const [pontos, setPontos] = useState(false)
  const desenho = useMemo(() => desenharPlanta(projeto, res, { escala, curvas, ruas, pontos }), [projeto, res, escala, curvas, ruas, pontos])

  if (!projeto.rede.nos.length) return <p className="vazio pad">Trace a rede no mapa para gerar a planta.</p>

  return (
    <div className="planta-wrap">
      <div className="barra-tabela perfil-barra">
        <label>
          Escala 1:{' '}
          <select value={escala} onChange={(e) => setEscala(Number(e.target.value))} aria-label="Escala">
            {[250, 500, 1000, 2000, 5000].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="radio">
          <input type="checkbox" checked={curvas} disabled={!base?.curvas.length} onChange={(e) => setCurvas(e.target.checked)} /> Curvas de nível
        </label>
        <label className="radio">
          <input type="checkbox" checked={ruas} disabled={!base?.ruas.length} onChange={(e) => setRuas(e.target.checked)} /> Ruas
        </label>
        <label className="radio">
          <input type="checkbox" checked={pontos} disabled={!base?.pontos.length} onChange={(e) => setPontos(e.target.checked)} /> Pontos cotados
        </label>
        <span className="espaco" />
        <BotoesExportar desenho={desenho} nome="planta da rede" />
      </div>
      <p className="nota">
        Coordenadas UTM, textos dimensionados para a escala de impressão. PVs com cota do terreno / cota de fundo e altura de escavação; trechos com
        material, DN, extensão, declividade e vazão. Role para aproximar, arraste para mover; arraste um rótulo de PV para reposicioná-lo.
      </p>
      <VisualizadorDesenho desenho={desenho} aoMoverRotulo={moverRotulo} />
    </div>
  )
}
