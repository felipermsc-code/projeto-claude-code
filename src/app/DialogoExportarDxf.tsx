import { useState } from 'react'
import { baixarArquivo } from './arquivo'
import { dxfPlanta } from './exportarDxf'
import { useResultado } from './resultado'
import { useProjeto } from './store'

export default function DialogoExportarDxf({ aoFechar }: { aoFechar: () => void }) {
  const projeto = useProjeto((s) => s.projeto)
  const res = useResultado()
  const base = projeto.base
  const [escala, setEscala] = useState(1000)
  const [curvas, setCurvas] = useState(!!base?.curvas.length)
  const [ruas, setRuas] = useState(!!base?.ruas.length)
  const [pontos, setPontos] = useState(false)

  function exportar() {
    baixarArquivo(`${projeto.nome || 'projeto'} - planta.dxf`, dxfPlanta(projeto, res, { escala, curvas, ruas, pontos }))
    aoFechar()
  }

  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div className="modal pequeno" role="dialog" aria-label="Exportar planta em DXF" onClick={(e) => e.stopPropagation()}>
        <h2>
          Exportar planta (DXF)
          <button className="fechar" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </h2>
        <p className="nota">
          Desenho em coordenadas UTM, em camadas separadas (rede, PVs, setas, textos), pronto para AutoCAD, MicroStation, QGIS e similares. Os
          textos são dimensionados para a escala de impressão. Para o perfil, use o botão Exportar DXF na aba Perfil.
        </p>
        <label className="linha">
          <span>Escala de impressão 1:</span>
          <select value={escala} onChange={(e) => setEscala(Number(e.target.value))}>
            {[250, 500, 1000, 2000, 5000].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Incluir base topográfica</legend>
          <label className="radio">
            <input type="checkbox" checked={curvas} disabled={!base?.curvas.length} onChange={(e) => setCurvas(e.target.checked)} /> Curvas de nível
          </label>
          <label className="radio">
            <input type="checkbox" checked={ruas} disabled={!base?.ruas.length} onChange={(e) => setRuas(e.target.checked)} /> Ruas
          </label>
          <label className="radio">
            <input type="checkbox" checked={pontos} disabled={!base?.pontos.length} onChange={(e) => setPontos(e.target.checked)} /> Pontos cotados
          </label>
        </fieldset>
        <div className="acoes rodape">
          <button onClick={aoFechar}>Cancelar</button>
          <button className="primario" onClick={exportar} disabled={!projeto.rede.nos.length}>
            Exportar
          </button>
        </div>
      </div>
    </div>
  )
}
