import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { baixarArquivo } from './arquivo'
import { FONTE_DESENHO, paraDwg, type Desenho } from './desenho'
import { useProjeto } from './store'

/** Cores ACI usadas nas camadas, ajustadas para fundo branco. */
const COR: Record<number, string> = {
  1: '#d1342f',
  2: '#b58900',
  3: '#2b8a3e',
  4: '#0b8fa8',
  5: '#1d6fd8',
  6: '#7a1d6f',
  7: '#18212c',
  8: '#6b7280',
  9: '#d9a066',
  30: '#b5651d',
  32: '#8a5a2b',
}

/** Transformação desenho (m) → tela (px): X = x·s + tx, Y = −y·s + ty */
type Vista = { s: number; tx: number; ty: number }

/**
 * Pré-visualização do desenho técnico com a mesma leitura da tela de
 * traçado: escala uniforme, espessura de linha por camada, textos com
 * contorno branco (ocultos quando pequenos demais para ler). Roda do mouse
 * aproxima; arrastar move.
 */
export function VisualizadorDesenho({
  desenho,
  aoMoverRotulo,
}: {
  desenho: Desenho
  /** arraste de rótulo de PV: novo deslocamento (m) em relação ao PV; `inicio` no primeiro movimento */
  aoMoverRotulo?: (noId: string, dx: number, dy: number, inicio: boolean) => void
}) {
  const lim = useMemo(() => desenho.limites(), [desenho])
  const caixa = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ w: 800, h: 500 })
  const [vista, setVista] = useState<Vista | null>(null)
  const arraste = useRef<{ x: number; y: number; v: Vista } | null>(null)
  const arrasteRotulo = useRef<{ noId: string; nx: number; ny: number; gx: number; gy: number; iniciado: boolean } | null>(null)
  const [sobreRotulo, setSobreRotulo] = useState(false)

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setTam({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const ajustar = useCallback((): Vista | null => {
    if (!lim) return null
    const w = Math.max(lim.x1 - lim.x0, 1)
    const h = Math.max(lim.y1 - lim.y0, 1)
    const s = Math.min((tam.w - 40) / w, (tam.h - 40) / h)
    return { s, tx: tam.w / 2 - ((lim.x0 + lim.x1) / 2) * s, ty: tam.h / 2 + ((lim.y0 + lim.y1) / 2) * s }
  }, [lim, tam])
  // enquadra automaticamente até o usuário mexer na vista (zoom, arraste ou rótulo)
  const interagiu = useRef(false)
  useEffect(() => {
    if (!interagiu.current) setVista(ajustar())
  }, [ajustar])

  if (!lim) return <p className="vazio pad">Nada para desenhar ainda.</p>
  const v = vista ?? ajustar()!
  /** ponto da tela → coordenadas do desenho (m) */
  const paraDesenho = (ev: { clientX: number; clientY: number }) => {
    const r = caixa.current!.getBoundingClientRect()
    return { x: (ev.clientX - r.left - v.tx) / v.s, y: -(ev.clientY - r.top - v.ty) / v.s }
  }
  const folga = 4 / v.s
  const alcaEm = (x: number, y: number) =>
    [...desenho.alcas].reverse().find((a) => x >= a.x0 - folga && x <= a.x1 + folga && y >= a.y0 - folga && y <= a.y1 + folga)
  const X = (x: number) => x * v.s + v.tx
  const Y = (y: number) => -y * v.s + v.ty
  const cor = (c: string) => COR[desenho.camadas.get(c) ?? 7] ?? '#18212c'
  const peso = (c: string) => Math.max(0.8, (desenho.pesos.get(c) ?? 0.18) * 6)
  const tracejado = `${Math.max(6, 1.25 * desenho.escalaTracejado * v.s)} ${Math.max(4, 0.75 * desenho.escalaTracejado * v.s)}`
  const visivel = (x: number, y: number, r = 0) => {
    const px = X(x)
    const py = Y(y)
    return px > -r - 200 && px < tam.w + r + 200 && py > -r - 200 && py < tam.h + r + 200
  }

  const linhas: React.ReactNode[] = []
  const textos: React.ReactNode[] = []
  desenho.entidades.forEach((e, i) => {
    switch (e.t) {
      case 'linha':
        linhas.push(
          <line key={i} x1={X(e.x1)} y1={Y(e.y1)} x2={X(e.x2)} y2={Y(e.y2)} stroke={cor(e.c)} strokeWidth={peso(e.c)} strokeDasharray={e.tracejada ? tracejado : undefined} strokeLinecap="round" />,
        )
        break
      case 'polilinha': {
        const pts = e.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')
        linhas.push(
          e.fechada ? (
            <polygon key={i} points={pts} fill="none" stroke={cor(e.c)} strokeWidth={peso(e.c)} />
          ) : (
            <polyline key={i} points={pts} fill="none" stroke={cor(e.c)} strokeWidth={peso(e.c)} strokeLinejoin="round" />
          ),
        )
        break
      }
      case 'circulo':
        textos.push(<circle key={i} cx={X(e.x)} cy={Y(e.y)} r={Math.max(3, e.r * v.s)} fill="#fff" stroke={cor(e.c)} strokeWidth={Math.max(1.5, peso(e.c))} />)
        break
      case 'ponto':
        linhas.push(<circle key={i} cx={X(e.x)} cy={Y(e.y)} r={2} fill={cor(e.c)} />)
        break
      case 'solido':
        linhas.push(<polygon key={i} points={[e.a, e.b, e.d].map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} fill={cor(e.c)} />)
        break
      case 'texto': {
        const px = e.h * v.s
        if (px < 4 || !visivel(e.x, e.y, px * e.s.length)) break // ilegível ou fora da tela
        textos.push(
          <text
            key={i}
            x={X(e.x)}
            y={Y(e.y)}
            fontSize={px}
            fill={cor(e.c)}
            stroke="#fff"
            strokeWidth={Math.max(2, px * 0.22)}
            strokeLinejoin="round"
            paintOrder="stroke"
            fontWeight={e.c.includes('PROF') ? 700 : 400}
            textAnchor={e.ha === 1 ? 'middle' : e.ha === 2 ? 'end' : 'start'}
            dominantBaseline={e.va === 2 ? 'central' : e.va === 3 ? 'hanging' : 'alphabetic'}
            transform={e.rot ? `rotate(${-e.rot} ${X(e.x)} ${Y(e.y)})` : undefined}
          >
            {e.s}
          </text>,
        )
        break
      }
    }
  })

  return (
    <div className="visualizador" ref={caixa}>
      <svg
        width={tam.w}
        height={tam.h}
        fontFamily={`${FONTE_DESENHO}, Helvetica, sans-serif`}
        onWheel={(ev) => {
          const r = (ev.currentTarget as SVGSVGElement).getBoundingClientRect()
          const mx = ev.clientX - r.left
          const my = ev.clientY - r.top
          interagiu.current = true
          const f = ev.deltaY > 0 ? 1 / 1.25 : 1.25
          setVista({ s: v.s * f, tx: mx - (mx - v.tx) * f, ty: my - (my - v.ty) * f })
        }}
        style={{ cursor: sobreRotulo ? 'move' : undefined }}
        onPointerDown={(ev) => {
          ;(ev.currentTarget as Element).setPointerCapture?.(ev.pointerId)
          interagiu.current = true
          const p = paraDesenho(ev)
          const a = aoMoverRotulo && alcaEm(p.x, p.y)
          if (a) {
            arrasteRotulo.current = { noId: a.noId, nx: a.nx, ny: a.ny, gx: p.x - a.ax, gy: p.y - a.ay, iniciado: false }
            return
          }
          arraste.current = { x: ev.clientX, y: ev.clientY, v }
        }}
        onPointerMove={(ev) => {
          const r = arrasteRotulo.current
          if (r && aoMoverRotulo) {
            const p = paraDesenho(ev)
            aoMoverRotulo(r.noId, p.x - r.gx - r.nx, p.y - r.gy - r.ny, !r.iniciado)
            r.iniciado = true
            return
          }
          const a = arraste.current
          if (a) setVista({ ...a.v, tx: a.v.tx + ev.clientX - a.x, ty: a.v.ty + ev.clientY - a.y })
          else if (aoMoverRotulo) {
            const p = paraDesenho(ev)
            setSobreRotulo(!!alcaEm(p.x, p.y))
          }
        }}
        onPointerUp={() => {
          arraste.current = null
          arrasteRotulo.current = null
        }}
      >
        <rect width={tam.w} height={tam.h} fill="#f7f8f6" />
        <g>{linhas}</g>
        <g>{textos}</g>
      </svg>
      <button
        className="ajustar"
        onClick={() => {
          interagiu.current = false
          setVista(ajustar())
        }}
      >
        Ajustar à tela
      </button>
    </div>
  )
}

/** Botão de exportação DWG de um desenho. */
export function BotoesExportar({ desenho, nome }: { desenho: Desenho; nome: string }) {
  const [gerando, setGerando] = useState(false)
  const setMensagem = useProjeto((s) => s.setMensagem)
  const projeto = useProjeto((s) => s.projeto.nome) || 'projeto'
  async function dwg() {
    setGerando(true)
    try {
      baixarArquivo(`${projeto} - ${nome}.dwg`, await paraDwg(desenho))
    } catch (e) {
      setMensagem(`Não foi possível gerar o DWG: ${(e as Error).message}. Use o DXF.`)
    } finally {
      setGerando(false)
    }
  }
  return (
    <>
      <button className="primario" onClick={dwg} disabled={gerando} title="AutoCAD 2000 ou mais recente">
        {gerando ? 'Gerando DWG…' : 'Exportar DWG'}
      </button>
    </>
  )
}
