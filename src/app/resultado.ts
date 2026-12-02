import { useMemo } from 'react'
import { dimensionar, type ResultadoCalculo } from '../engine'
import { useProjeto } from './store'

/** Resultado do dimensionamento, recalculado automaticamente a cada alteração. */
export function useResultado(): ResultadoCalculo {
  const rede = useProjeto((s) => s.projeto.rede)
  const parametros = useProjeto((s) => s.projeto.parametros)
  const materiais = useProjeto((s) => s.projeto.materiais)
  return useMemo(() => dimensionar(rede, parametros, materiais), [rede, parametros, materiais])
}

export type StatusTrecho = 'ok' | 'aviso' | 'erro' | 'pendente'

export function statusPorTrecho(r: ResultadoCalculo): Map<string, StatusTrecho> {
  const m = new Map<string, StatusTrecho>()
  for (const t of r.trechos) m.set(t.trechoId, 'ok')
  for (const o of r.observacoes) {
    if (!o.trechoId) continue
    if (o.nivel === 'erro') m.set(o.trechoId, 'erro')
    else if (m.get(o.trechoId) !== 'erro') m.set(o.trechoId, 'aviso')
  }
  return m
}

export const fmt = (v: number | null | undefined, casas = 2) =>
  v == null || !Number.isFinite(v) ? '–' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
