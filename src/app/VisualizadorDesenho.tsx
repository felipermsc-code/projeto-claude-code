import { useEffect, useMemo, useRef, useState } from 'react'
import { baixarArquivo } from './arquivo'
import { paraDwg, paraDxf, type Desenho } from './desenho'
import { useProjeto } from './store'

/** Cores ACI usadas nas camadas, ajustadas para fundo branco. */
const COR: Record<number, string> = {
  1: '#d1342f',
  2: '#b58900',
  3: '#2b8a3e',
  4: '#0b8fa8',
  5: '#1d4ed8',
  6: '#9c36b5',
  7: '#18212c',
  8: '#6b7280',
  9: '#a3a3a3',
  30: '#e8590c',
  32: '#8a5a2b',
}

type Caixa = { x: number; y: number; w: number; h: number }

/** Pré-visualização do desenho técnico, com zoom (roda) e arraste. */
export function VisualizadorDesenho({ desenho }: { desenho: Desenho }) {
  const lim = useMemo(() => desenho.limites(), [desenho])
  const ajuste = useMemo<Caixa | null>(() => {
    if (!lim) return null
    const m = Math.max(lim.x1 - lim.x0, lim.y1 - lim.y0) * 0.04 + 1
    return { x: lim.x0 - m, y: -lim.y1 - m, w: lim.x1 - lim.x0 + 2 * m, h: lim.y1 - lim.y0 + 2 * m }
  }, [lim])
  const [vista, setVista] = useState<Caixa | null>(ajuste)
  useEffect(() => setVista(ajuste), [ajuste])
  const svg = useRef<SVGSVGElement>(null)
  const arraste = useRef<{ x: number; y: number; v: Caixa } | null>(null)

  if (!ajuste || !vista) return <p className="vazio pad">Nada para desenhar ainda.</p>

  const paraDesenho = (ev: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    const esc = Math.max(vista.w / r.width, vista.h / r.height)
    const cx = vista.x + vista.w / 2 + (ev.clientX - r.left - r.width / 2) * esc
    const cy = vista.y + vista.h / 2 + (ev.clientY - r.top - r.height / 2) * esc
    return { cx, cy, esc }
  }

  const cor = (c: string) => COR[desenho.camadas.get(c) ?? 7] ?? '#18212c'
  const els = desenho.entidades.map((e, i) => {
    switch (e.t) {
      case 'linha':
        return (
          <line
            key={i}
            x1={e.x1}
            y1={-e.y1}
            x2={e.x2}
            y2={-e.y2}
            stroke={cor(e.c)}
            strokeDasharray={e.tracejada ? `${1.25 * desenho.escalaTracejado} ${0.75 * desenho.escalaTracejado}` : undefined}
          />
        )
      case 'polilinha':
        return (
          <polyline key={i} points={e.pts.map(([x, y]) => `${x},${-y}`).join(' ') + (e.fechada ? ` ${e.pts[0][0]},${-e.pts[0][1]}` : '')} fill="none" stroke={cor(e.c)} />
        )
      case 'circulo':
        return <circle key={i} cx={e.x} cy={-e.y} r={e.r} fill="#fff" stroke={cor(e.c)} />
      case 'ponto':
        return <circle key={i} cx={e.x} cy={-e.y} r={0.15} fill={cor(e.c)} />
      case 'solido':
        return <polygon key={i} points={[e.a, e.b, e.d].map(([x, y]) => `${x},${-y}`).join(' ')} fill={cor(e.c)} stroke="none" />
      case 'texto':
        return (
          <text
            key={i}
            x={e.x}
            y={-e.y}
            fontSize={e.h}
            fill={cor(e.c)}
            textAnchor={e.ha === 1 ? 'middle' : e.ha === 2 ? 'end' : 'start'}
            dominantBaseline={e.va === 2 ? 'central' : e.va === 3 ? 'hanging' : 'alphabetic'}
            transform={e.rot ? `rotate(${-e.rot} ${e.x} ${-e.y})` : undefined}
          >
            {e.s}
          </text>
        )
    }
  })

  return (
    <div className="visualizador">
      <svg
        ref={svg}
        viewBox={`${vista.x} ${vista.y} ${vista.w} ${vista.h}`}
        preserveAspectRatio="xMidYMid meet"
        fontFamily="Arial, Helvetica, sans-serif"
        onWheel={(ev) => {
          const { cx, cy } = paraDesenho(ev)
          const f = ev.deltaY > 0 ? 1.2 : 1 / 1.2
          setVista({ x: cx - (cx - vista.x) * f, y: cy - (cy - vista.y) * f, w: vista.w * f, h: vista.h * f })
        }}
        onPointerDown={(ev) => {
          ;(ev.target as Element).setPointerCapture?.(ev.pointerId)
          arraste.current = { x: ev.clientX, y: ev.clientY, v: vista }
        }}
        onPointerMove={(ev) => {
          const a = arraste.current
          if (!a) return
          const { esc } = paraDesenho(ev)
          setVista({ ...a.v, x: a.v.x - (ev.clientX - a.x) * esc, y: a.v.y - (ev.clientY - a.y) * esc })
        }}
        onPointerUp={() => (arraste.current = null)}
      >
        <g strokeWidth={1} vectorEffect="non-scaling-stroke" style={{ vectorEffect: 'non-scaling-stroke' }}>
          {els}
        </g>
      </svg>
      <button className="ajustar" onClick={() => setVista(ajuste)}>
        Ajustar à tela
      </button>
    </div>
  )
}

/** Botões de exportação DWG/DXF de um desenho. */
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
      <button onClick={() => baixarArquivo(`${projeto} - ${nome}.dxf`, paraDxf(desenho))}>Exportar DXF</button>
    </>
  )
}
