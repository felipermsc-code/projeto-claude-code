import { useRef, useState } from 'react'
import { extrairBase, pareceUTM, type DxfLido, type Papel } from './dxf'
import { lerDwg } from './dwgLeitura'
import { nomeFuso, type FusoUTM } from './geo'
import { useProjeto } from './store'

const PAPEIS: [Papel, string][] = [
  ['curvas', 'Curvas de nível'],
  ['ruas', 'Ruas / quadras'],
  ['pontos', 'Pontos cotados'],
  ['ignorar', 'Ignorar'],
]

export default function DialogoImportarDwg({ aoFechar }: { aoFechar: () => void }) {
  const projeto = useProjeto((s) => s.projeto)
  const { importarBase, setMensagem } = useProjeto()
  const [lido, setLido] = useState<DxfLido | null>(null)
  const [nomeArq, setNomeArq] = useState('')
  const [papeis, setPapeis] = useState<Record<string, Papel>>({})
  const [fuso, setFuso] = useState<FusoUTM>(projeto.fuso ?? { zona: 23, sul: true })
  const [substituir, setSubstituir] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [lendo, setLendo] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErro(null)
    setLendo(true)
    try {
      if (!/\.dwg$/i.test(f.name)) throw new Error('Escolha um arquivo .dwg.')
      const l = await lerDwg(await f.arrayBuffer())
      if (!l.entidades.length) throw new Error('O arquivo não contém entidades de desenho.')
      setLido(l)
      setNomeArq(f.name)
      setPapeis(Object.fromEntries(l.camadas.map((c) => [c.nome, c.papel])))
    } catch (x) {
      setErro((x as Error).message)
      setLido(null)
    } finally {
      setLendo(false)
    }
  }

  function importar() {
    if (!lido) return
    const r = extrairBase(lido, papeis)
    if (!r.curvas.length && !r.ruas.length && !r.pontos.length) {
      setErro('Nada foi importado: escolha o tipo de pelo menos uma camada.')
      return
    }
    importarBase({ curvas: r.curvas, ruas: r.ruas, pontos: r.pontos }, fuso, substituir)
    const resumo = [
      r.curvas.length && `${r.curvas.length} curvas de nível`,
      r.ruas.length && `${r.ruas.length} linhas de ruas`,
      r.pontos.length && `${r.pontos.length} pontos cotados`,
    ]
      .filter(Boolean)
      .join(', ')
    setMensagem(`Importado: ${resumo}.${r.avisos.length ? ' ' + r.avisos.join(' ') : ''}`)
    aoFechar()
  }

  const fusoFixo = !!projeto.fuso
  const utmOk = lido ? pareceUTM(lido.limites) : true

  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div className="modal" role="dialog" aria-label="Importar DWG" onClick={(e) => e.stopPropagation()}>
        <h2>
          Importar topografia (DWG)
          <button className="fechar" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </h2>
        <p className="nota">
          Curvas de nível em 3D (cada curva com sua cota), ruas e pontos cotados (entidades POINT com cota ou textos com o valor). Coordenadas em
          UTM, em metros. Um mesmo arquivo pode ter tudo em camadas diferentes. Elementos dentro de blocos não são lidos: explode-os antes, se for o caso.
        </p>
        <div className="barra-tabela">
          <button className="primario" onClick={() => arquivo.current?.click()} disabled={lendo}>
            {lendo ? 'Lendo…' : lido ? 'Escolher outro arquivo' : 'Escolher arquivo DWG'}
          </button>
          {nomeArq && <span className="nota">{nomeArq}</span>}
          <input ref={arquivo} type="file" accept=".dwg" hidden onChange={escolher} />
        </div>
        {erro && <p className="erro-msg">{erro}</p>}

        {lido && (
          <>
            {!utmOk && (
              <p className="erro-msg">
                As coordenadas do desenho não parecem UTM (E entre 100.000 e 900.000 m, N entre 0 e 10.000.000 m). Verifique o sistema de
                coordenadas do arquivo antes de importar.
              </p>
            )}
            <h3>Camadas do desenho</h3>
            <table className="tabela camadas">
              <thead>
                <tr>
                  <th>Camada</th>
                  <th>Entidades</th>
                  <th>Usar como</th>
                </tr>
              </thead>
              <tbody>
                {lido.camadas.map((c) => (
                  <tr key={c.nome}>
                    <td className="calc esq">{c.nome}</td>
                    <td className="calc esq">
                      {Object.entries(c.contagem)
                        .map(([t, n]) => `${n} ${t}`)
                        .join(', ')}
                    </td>
                    <td>
                      <select value={papeis[c.nome]} onChange={(e) => setPapeis({ ...papeis, [c.nome]: e.target.value as Papel })} aria-label={`Tipo da camada ${c.nome}`}>
                        {PAPEIS.map(([v, t]) => (
                          <option key={v} value={v}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="colunas" style={{ marginTop: 12 }}>
              <fieldset>
                <legend>Sistema de coordenadas</legend>
                {fusoFixo ? (
                  <p className="nota">O projeto já usa {nomeFuso(fuso)}; o desenho precisa estar no mesmo fuso.</p>
                ) : (
                  <>
                    <label className="linha">
                      <span>Fuso UTM (SIRGAS 2000)</span>
                      <select value={fuso.zona} onChange={(e) => setFuso({ ...fuso, zona: Number(e.target.value) })}>
                        {[18, 19, 20, 21, 22, 23, 24, 25].map((z) => (
                          <option key={z} value={z}>
                            {z}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="linha">
                      <span>Hemisfério</span>
                      <select value={fuso.sul ? 'S' : 'N'} onChange={(e) => setFuso({ ...fuso, sul: e.target.value === 'S' })}>
                        <option value="S">Sul</option>
                        <option value="N">Norte</option>
                      </select>
                    </label>
                    <p className="nota">Ex.: SP, RJ, MG e PR: 22 ou 23 · SC e RS: 22 · BA: 23 ou 24 · Nordeste: 24 ou 25.</p>
                  </>
                )}
              </fieldset>
              <fieldset>
                <legend>Base já existente</legend>
                <label className="radio">
                  <input type="radio" checked={substituir} onChange={() => setSubstituir(true)} /> Substituir os tipos importados
                </label>
                <label className="radio">
                  <input type="radio" checked={!substituir} onChange={() => setSubstituir(false)} /> Acrescentar à base atual
                </label>
                <p className="nota">As cotas dos PVs que não foram digitadas à mão serão recalculadas pela nova base.</p>
              </fieldset>
            </div>
          </>
        )}
        <div className="acoes rodape">
          <button onClick={aoFechar}>Cancelar</button>
          <button className="primario" onClick={importar} disabled={!lido}>
            Importar
          </button>
        </div>
      </div>
    </div>
  )
}
