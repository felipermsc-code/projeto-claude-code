/**
 * Cota do terreno estimada por modelo digital de elevação (SRTM, 30 m),
 * consultando serviços públicos gratuitos a partir do navegador.
 * Precisão vertical de alguns metros: serve para estudos preliminares.
 */

type Local = { lat: number; lon: number }

const LOTE = 100

async function openTopoData(locais: Local[]): Promise<(number | null)[]> {
  const q = locais.map((l) => `${l.lat.toFixed(6)},${l.lon.toFixed(6)}`).join('|')
  const r = await fetch(`https://api.opentopodata.org/v1/srtm30m?locations=${q}`)
  if (!r.ok) throw new Error(`OpenTopoData respondeu ${r.status}`)
  const j = await r.json()
  if (j.status !== 'OK') throw new Error(j.error ?? 'resposta inválida')
  return j.results.map((x: { elevation: number | null }) => (Number.isFinite(x.elevation) ? x.elevation : null))
}

async function openElevation(locais: Local[]): Promise<(number | null)[]> {
  const r = await fetch('https://api.open-elevation.com/api/v1/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locations: locais.map((l) => ({ latitude: l.lat, longitude: l.lon })) }),
  })
  if (!r.ok) throw new Error(`Open-Elevation respondeu ${r.status}`)
  const j = await r.json()
  return j.results.map((x: { elevation: number }) => (Number.isFinite(x.elevation) ? x.elevation : null))
}

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/** Consulta em lotes (limite de 100 pontos e ~1 requisição/s dos serviços públicos). */
export async function cotasPorRelevo(locais: Local[], progresso?: (feitos: number) => void): Promise<(number | null)[]> {
  const saida: (number | null)[] = []
  for (let i = 0; i < locais.length; i += LOTE) {
    const lote = locais.slice(i, i + LOTE)
    let r: (number | null)[]
    try {
      r = await openTopoData(lote)
    } catch {
      try {
        r = await openElevation(lote)
      } catch {
        throw new Error('Os serviços de relevo não responderam. Verifique a conexão com a internet e tente de novo em alguns minutos.')
      }
    }
    saida.push(...r)
    progresso?.(saida.length)
    if (i + LOTE < locais.length) await espera(1100)
  }
  return saida
}
