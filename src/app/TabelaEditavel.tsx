import { CampoNumero, CampoTexto, lerNumero } from './campos'

export type Coluna<T> =
  | { titulo: string; tipo: 'texto'; get: (l: T) => string; set: (l: T, v: string) => T; largura?: number }
  | { titulo: string; tipo: 'numero'; get: (l: T) => number | null; set: (l: T, v: number) => T; casas?: number; largura?: number }
  | { titulo: string; tipo: 'select'; get: (l: T) => string; set: (l: T, v: string) => T; opcoes: [string, string][]; largura?: number }
  | { titulo: string; tipo: 'fixo'; get: (l: T) => string; largura?: number }

/**
 * Tabela editável no estilo planilha. Colar uma coluna do Excel numa célula
 * numérica preenche as linhas seguintes.
 */
export default function TabelaEditavel<T>({
  linhas,
  colunas,
  chave,
  aoMudar,
  aoRemover,
}: {
  linhas: T[]
  colunas: Coluna<T>[]
  chave: (l: T, i: number) => string
  /** recebe a lista inteira já alterada */
  aoMudar: (novas: T[]) => void
  aoRemover?: (i: number) => void
}) {
  const muda = (i: number, nova: T) => aoMudar(linhas.map((l, j) => (j === i ? nova : l)))

  function colar(e: React.ClipboardEvent, inicio: number, c: Extract<Coluna<T>, { tipo: 'numero' }>) {
    const txt = e.clipboardData.getData('text').replace(/\r/g, '')
    const valores = txt.split('\n')
    if (valores[valores.length - 1] === '') valores.pop()
    if (valores.length < 2) return
    e.preventDefault()
    const novas = [...linhas]
    valores.forEach((v, k) => {
      const n = lerNumero(v.split('\t')[0])
      const i = inicio + k
      if (i < novas.length && n != null && !Number.isNaN(n)) novas[i] = c.set(novas[i], n)
    })
    aoMudar(novas)
  }

  return (
    <table className="tabela">
      <thead>
        <tr>
          {colunas.map((c) => (
            <th key={c.titulo} style={c.largura ? { minWidth: c.largura } : undefined}>
              {c.titulo}
            </th>
          ))}
          {aoRemover && <th />}
        </tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={chave(l, i)}>
            {colunas.map((c) => {
              if (c.tipo === 'fixo')
                return (
                  <td key={c.titulo} className="calc">
                    {c.get(l)}
                  </td>
                )
              if (c.tipo === 'texto')
                return (
                  <td key={c.titulo}>
                    <CampoTexto valor={c.get(l)} aoMudar={(v) => muda(i, c.set(l, v))} rotulo={c.titulo} />
                  </td>
                )
              if (c.tipo === 'select')
                return (
                  <td key={c.titulo}>
                    <select value={c.get(l)} onChange={(e) => muda(i, c.set(l, e.target.value))} aria-label={c.titulo}>
                      {c.opcoes.map(([v, t]) => (
                        <option key={v} value={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                )
              return (
                <td key={c.titulo} onPaste={(e) => colar(e, i, c)}>
                  <CampoNumero valor={c.get(l)} casas={c.casas} aoMudar={(v) => v != null && muda(i, c.set(l, v))} rotulo={c.titulo} />
                </td>
              )
            })}
            {aoRemover && (
              <td className="remover">
                <button onClick={() => aoRemover(i)} title="Remover linha" aria-label="Remover linha">
                  ×
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
