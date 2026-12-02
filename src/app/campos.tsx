import { useEffect, useState } from 'react'

export function lerNumero(s: string): number | null {
  const t = s.trim().replace(/\s/g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

function mostrar(v: number | null | undefined, casas?: number) {
  if (v == null) return ''
  return casas == null ? String(v).replace('.', ',') : v.toFixed(casas).replace('.', ',')
}

/**
 * Campo numérico que aceita vírgula decimal e só grava ao sair do campo
 * (ou Enter). Vazio vira null quando `anulavel`.
 */
export function CampoNumero({
  valor,
  aoMudar,
  anulavel = false,
  casas,
  placeholder,
  className,
  rotulo,
}: {
  valor: number | null | undefined
  aoMudar: (v: number | null) => void
  anulavel?: boolean
  casas?: number
  placeholder?: string
  className?: string
  rotulo?: string
}) {
  const [texto, setTexto] = useState(mostrar(valor, casas))
  const [invalido, setInvalido] = useState(false)
  useEffect(() => {
    setTexto(mostrar(valor, casas))
    setInvalido(false)
  }, [valor, casas])

  function gravar() {
    const n = lerNumero(texto)
    if (n === null && anulavel) {
      if (valor != null) aoMudar(null)
      return
    }
    if (n === null || Number.isNaN(n)) {
      setInvalido(true)
      return
    }
    setInvalido(false)
    if (n !== valor) aoMudar(n)
  }

  return (
    <input
      className={`num ${invalido ? 'invalido' : ''} ${className ?? ''}`}
      inputMode="decimal"
      value={texto}
      placeholder={placeholder}
      aria-label={rotulo}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={gravar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setTexto(mostrar(valor, casas))
          ;(e.target as HTMLInputElement).blur()
        }
      }}
    />
  )
}

export function CampoTexto({
  valor,
  aoMudar,
  rotulo,
}: {
  valor: string
  aoMudar: (v: string) => void
  rotulo?: string
}) {
  const [texto, setTexto] = useState(valor)
  useEffect(() => setTexto(valor), [valor])
  return (
    <input
      value={texto}
      aria-label={rotulo}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => texto !== valor && aoMudar(texto)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

export const TIPOS_NO = [
  { sigla: 'PV', nome: 'Poço de visita' },
  { sigla: 'PI', nome: 'Poço de inspeção' },
  { sigla: 'TL', nome: 'Terminal de limpeza' },
  { sigla: 'CP', nome: 'Caixa de passagem' },
  { sigla: 'TQ', nome: 'PV com tubo de queda' },
  { sigla: 'TIL', nome: 'Tubo de inspeção e limpeza' },
]
