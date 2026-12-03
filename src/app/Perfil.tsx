import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { baixarArquivo } from './arquivo'
import { paraDwg } from './desenho'
import { desenharPerfil } from './plantas'
import { coletores, degrauNoPV, montarPerfil, passoEscala, type Perfil as TPerfil } from './perfil'
import { fmt, statusPorTrecho, useResultado } from './resultado'
import { useProjeto } from './store'

const ESQ = 170 // margem esquerda (rótulos da tabela)
const DIR = 30
const TOPO = 24
const ALT_GRAF = 360
const ALT_LINHA = 58
const LINHAS = ['PV', 'Cota do terreno (m)', 'Cota do coletor (m)', 'Profundidade (m)', 'Extensão (m)', 'Declividade (m/m)', 'DN (mm)']

const COR = {
  terreno: '#8a5a2b',
  solo: '#f1e7d6',
  tubo: '#5d6b7d',
  agua: '#3d8fe0',
  pv: '#13202f',
  grade: '#e3e7ec',
  texto: '#18212c',
  texto2: '#5b6776',
  degrau: '#7a1d6f',
}

export default function Perfil() {
  const rede = useProjeto((s) => s.projeto.rede)
  const materiais = useProjeto((s) => s.projeto.materiais)
  const nomeProjeto = useProjeto((s) => s.projeto.nome)
  const selecao = useProjeto((s) => s.selecao)
  const setSelecao = useProjeto((s) => s.setSelecao)
  const resultado = useResultado()
  const lista = coletores(resultado)

  // coletor inicial: o do trecho selecionado, senão o principal
  const coletorSel = selecao?.tipo === 'trecho' ? resultado.trechos.find((t) => t.trechoId === selecao.id)?.coletor : undefined
  const [coletor, setColetor] = useState<number>(coletorSel ?? 1)
  useEffect(() => {
    if (coletorSel) setColetor(coletorSel)
  }, [coletorSel])
  const [ateExutorio, setAteExutorio] = useState(false)
  const [laminaInicio, setLaminaInicio] = useState(true)
  const [escH, setEscH] = useState(1000)
  const [escV, setEscV] = useState(100)
  const opPerfil = { escalaH: escH, escalaV: escV, titulo: `${nomeProjeto} - coletor ${coletor}${ateExutorio ? ' até o exutório' : ''}` }

  const perfil = useMemo(
    () => montarPerfil(rede, resultado, coletor, ateExutorio, (id) => materiais.find((m) => m.id === id)?.nome ?? id),
    [rede, resultado, coletor, ateExutorio, materiais],
  )

  const caixa = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [largura, setLargura] = useState(1000)
  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(600, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (!lista.length) return <p className="vazio pad">Sem resultados: trace a rede e informe as cotas do terreno para ver o perfil.</p>

  function textoSVG() {
    const s = new XMLSerializer().serializeToString(svg.current!)
    return s.includes('xmlns=') ? s : s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  }
  const nomeArq = `${nomeProjeto || 'projeto'} - perfil coletor ${coletor}`
  function exportarSVG() {
    baixarArquivo(`${nomeArq}.svg`, new Blob([textoSVG()], { type: 'image/svg+xml' }))
  }
  function exportarPNG() {
    const el = svg.current!
    const w = el.viewBox.baseVal.width
    const h = el.viewBox.baseVal.height
    const img = new Image()
    const url = URL.createObjectURL(new Blob([textoSVG()], { type: 'image/svg+xml' }))
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = w * 2
      c.height = h * 2
      const g = c.getContext('2d')!
      g.fillStyle = '#fff'
      g.fillRect(0, 0, c.width, c.height)
      g.scale(2, 2)
      g.drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      c.toBlob((b) => b && baixarArquivo(`${nomeArq}.png`, b), 'image/png')
    }
    img.src = url
  }

  return (
    <div className="perfil-wrap">
      <div className="barra-tabela perfil-barra">
        <label>
          Coletor{' '}
          <select value={coletor} onChange={(e) => setColetor(Number(e.target.value))}>
            {lista.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="radio">
          <input type="checkbox" checked={ateExutorio} onChange={(e) => setAteExutorio(e.target.checked)} /> Seguir até o exutório
        </label>
        <label className="radio">
          <input type="checkbox" checked={laminaInicio} onChange={(e) => setLaminaInicio(e.target.checked)} /> Mostrar lâmina de início de plano
        </label>
        <span className="espaco" />
        <label>
          Escalas H 1:
          <select value={escH} onChange={(e) => setEscH(Number(e.target.value))} aria-label="Escala horizontal">
            {[500, 1000, 2000].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>{' '}
          V 1:
          <select value={escV} onChange={(e) => setEscV(Number(e.target.value))} aria-label="Escala vertical">
            {[50, 100, 200].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button
          className="primario"
          onClick={async () => {
            if (!perfil) return
            baixarArquivo(`${nomeArq}.dwg`, await paraDwg(desenharPerfil(perfil, opPerfil)))
          }}
        >
          Exportar DWG
        </button>
        <button onClick={exportarSVG}>Exportar SVG</button>
        <button onClick={exportarPNG}>Exportar PNG</button>
      </div>
      <div className="perfil-caixa" ref={caixa}>
        {perfil && (
          <Desenho
            ref={svg}
            perfil={perfil}
            largura={largura}
            laminaInicio={laminaInicio}
            status={statusPorTrecho(resultado)}
            selecionado={selecao?.tipo === 'trecho' ? selecao.id : null}
            aoClicar={(id) => setSelecao({ tipo: 'trecho', id })}
            titulo={`${nomeProjeto} – coletor ${coletor}${ateExutorio ? ' até o exutório' : ''}`}
          />
        )}
      </div>
    </div>
  )
}

export function Desenho({
  ref,
  perfil,
  largura,
  laminaInicio,
  status,
  selecionado,
  aoClicar,
  titulo,
}: {
  ref: React.Ref<SVGSVGElement>
  perfil: TPerfil
  largura: number
  laminaInicio: boolean
  status: Map<string, string>
  selecionado: string | null
  aoClicar: (id: string) => void
  titulo: string
}) {
  const { segmentos, pontos, extensao } = perfil
  const W = largura
  const larguraUtil = W - ESQ - DIR

  const cotas = [...pontos.map((p) => p.cotaTerreno), ...pontos.map((p) => p.cotaFundo)]
  let yMin = Math.min(...cotas)
  let yMax = Math.max(...cotas)
  const folga = Math.max(0.5, (yMax - yMin) * 0.08)
  yMin -= folga
  yMax += folga
  const passoY = passoEscala(yMax - yMin, 8)
  yMin = Math.floor(yMin / passoY) * passoY
  yMax = Math.ceil(yMax / passoY) * passoY
  const passoX = passoEscala(extensao, Math.max(4, Math.floor(larguraUtil / 90)))

  const sx = (x: number) => ESQ + (x / extensao) * larguraUtil
  const sy = (y: number) => TOPO + ((yMax - y) / (yMax - yMin)) * ALT_GRAF
  const exagero = (ALT_GRAF / (yMax - yMin)) / (larguraUtil / extensao)

  const baseTabela = TOPO + ALT_GRAF + 34
  const H = baseTabela + LINHAS.length * ALT_LINHA + 8

  const ticksY: number[] = []
  for (let y = yMin; y <= yMax + 1e-9; y += passoY) ticksY.push(y)
  const ticksX: number[] = []
  for (let x = 0; x <= extensao + 1e-9; x += passoX) ticksX.push(x)

  const terreno = pontos.map((p) => `${sx(p.x)},${sy(p.cotaTerreno)}`).join(' ')
  const solo = `${sx(0)},${sy(yMin)} ${terreno} ${sx(extensao)},${sy(yMin)}`

  // texto vertical numa célula da tabela
  const vert = (x: number, linha: number, txt: string, cor = COR.texto, negrito = false) => (
    <text
      key={`${linha}-${x}-${txt}`}
      transform={`translate(${x + 4},${baseTabela + (linha + 1) * ALT_LINHA - 5}) rotate(-90)`}
      fontSize={11}
      fill={cor}
      fontWeight={negrito ? 600 : 400}
    >
      {txt}
    </text>
  )
  // texto horizontal centrado num trecho (vertical se não couber)
  const centro = (x0: number, x1: number, linha: number, txt: string) => {
    const cx = (sx(x0) + sx(x1)) / 2
    if (sx(x1) - sx(x0) > txt.length * 6.5 + 8)
      return (
        <text key={`${linha}-${x0}`} x={cx} y={baseTabela + linha * ALT_LINHA + ALT_LINHA / 2 + 4} fontSize={11} textAnchor="middle" fill={COR.texto}>
          {txt}
        </text>
      )
    return vert(cx - 8, linha, txt)
  }

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width={W} height={H} fontFamily="Arial, Helvetica, sans-serif" style={{ background: '#fff' }}>
      <text x={ESQ} y={14} fontSize={13} fontWeight={600} fill={COR.texto}>
        {titulo}
      </text>
      <text x={W - DIR} y={14} fontSize={11} textAnchor="end" fill={COR.texto2}>
        Escala vertical exagerada {fmt(exagero, 0)}×
      </text>

      {/* grade */}
      {ticksY.map((y) => (
        <g key={`gy${y}`}>
          <line x1={ESQ} x2={W - DIR} y1={sy(y)} y2={sy(y)} stroke={COR.grade} />
          <text x={ESQ - 6} y={sy(y) + 4} fontSize={11} textAnchor="end" fill={COR.texto2}>
            {fmt(y, passoY < 1 ? 1 : 0)}
          </text>
        </g>
      ))}
      {ticksX.map((x) => (
        <g key={`gx${x}`}>
          <line x1={sx(x)} x2={sx(x)} y1={TOPO} y2={TOPO + ALT_GRAF} stroke={COR.grade} />
          <text x={sx(x)} y={TOPO + ALT_GRAF + 15} fontSize={11} textAnchor="middle" fill={COR.texto2}>
            {fmt(x, 0)}
          </text>
        </g>
      ))}
      <text x={ESQ - 6} y={TOPO + ALT_GRAF + 15} fontSize={11} textAnchor="end" fill={COR.texto2}>
        dist. (m)
      </text>

      {/* solo e terreno */}
      <polygon points={solo} fill={COR.solo} />
      <polyline points={terreno} fill="none" stroke={COR.terreno} strokeWidth={2} />

      {/* tubos e lâminas */}
      {segmentos.map((s) => {
        const D = s.r.diametro / 1000
        const x0 = sx(s.x0)
        const x1 = sx(s.x1)
        const cm = s.r.cotaColetorMontante
        const cj = s.r.cotaColetorJusante
        const agua = (yD: number | null) =>
          yD == null ? null : `${x0},${sy(cm)} ${x1},${sy(cj)} ${x1},${sy(cj + yD * D)} ${x0},${sy(cm + yD * D)}`
        const af = agua(s.r.laminaFim)
        const ai = agua(s.r.laminaInicio)
        const st = status.get(s.trechoId)
        const sel = selecionado === s.trechoId
        return (
          <g key={s.trechoId} onClick={() => aoClicar(s.trechoId)} style={{ cursor: 'pointer' }}>
            <title>
              {`${s.nome}: DN ${s.r.diametro} · I = ${fmt(s.r.declividade, 5)} m/m · L = ${fmt(s.r.extensao)} m\n` +
                `y/D início ${fmt(s.r.laminaInicio)} · fim ${fmt(s.r.laminaFim)} · V fim ${fmt(s.r.velocidadeFim)} m/s · σ ${fmt(s.r.tensaoTrativaInicio)} Pa`}
            </title>
            <polygon
              points={`${x0},${sy(cm)} ${x1},${sy(cj)} ${x1},${sy(cj + D)} ${x0},${sy(cm + D)}`}
              fill="#fff"
              stroke={sel ? '#e0a800' : st === 'erro' ? '#d1342f' : st === 'aviso' ? '#d98b00' : COR.tubo}
              strokeWidth={sel ? 3 : 1.5}
            />
            {af && <polygon points={af} fill={COR.agua} opacity={0.55} />}
            {laminaInicio && ai && <polygon points={ai} fill={COR.agua} opacity={0.5} />}
            <line x1={x0} y1={sy(cm)} x2={x1} y2={sy(cj)} stroke={COR.tubo} strokeWidth={2} />
            {/* área de clique mais larga */}
            <line x1={x0} y1={sy(cm + D / 2)} x2={x1} y2={sy(cj + D / 2)} stroke="transparent" strokeWidth={14} />
          </g>
        )
      })}

      {/* PVs */}
      {pontos.map((p) => (
        <g key={p.noId}>
          <rect
            x={sx(p.x) - 3}
            y={sy(p.cotaTerreno)}
            width={6}
            height={Math.max(1, sy(p.cotaFundo) - sy(p.cotaTerreno))}
            fill="#fff"
            stroke={COR.pv}
            strokeWidth={1.2}
          />
          <text x={sx(p.x)} y={sy(p.cotaTerreno) - 6} fontSize={11} fontWeight={600} textAnchor="middle" fill={COR.pv}>
            {p.nome}
          </text>
          {degrauNoPV(p) > 0 && (
            // degrau: cota vertical da chegada do tubo até o fundo da caixa
            <g stroke={COR.degrau} fill={COR.degrau}>
              <line x1={sx(p.x) - 7} x2={sx(p.x) - 7} y1={sy(p.cotaChegada!)} y2={sy(p.cotaFundo)} />
              <line x1={sx(p.x) - 10} x2={sx(p.x) - 4} y1={sy(p.cotaChegada!)} y2={sy(p.cotaChegada!)} />
              <line x1={sx(p.x) - 10} x2={sx(p.x) - 4} y1={sy(p.cotaFundo)} y2={sy(p.cotaFundo)} />
              <text
                x={sx(p.x) - 12}
                y={(sy(p.cotaChegada!) + sy(p.cotaFundo)) / 2 + 4}
                fontSize={11}
                textAnchor="end"
                stroke="#fff"
                strokeWidth={3}
                paintOrder="stroke"
              >
                DG= {fmt(degrauNoPV(p), 2)}
              </text>
            </g>
          )}
        </g>
      ))}

      {/* tabela ("guitarra") */}
      {LINHAS.map((rot, i) => (
        <g key={rot}>
          <rect x={0} y={baseTabela + i * ALT_LINHA} width={W - DIR} height={ALT_LINHA} fill={i % 2 ? '#f7f9fb' : '#fff'} stroke={COR.grade} />
          <text x={8} y={baseTabela + i * ALT_LINHA + ALT_LINHA / 2 + 4} fontSize={11} fontWeight={600} fill={COR.texto2}>
            {rot}
          </text>
        </g>
      ))}
      <line x1={ESQ} x2={ESQ} y1={baseTabela} y2={baseTabela + LINHAS.length * ALT_LINHA} stroke={COR.grade} />
      {pontos.map((p) => {
        const x = sx(p.x) - 8
        const cot =
          p.cotaChegada != null && p.cotaSaida != null && Math.abs(p.cotaChegada - p.cotaSaida) > 0.0005
            ? `${fmt(p.cotaChegada, 3)} / ${fmt(p.cotaSaida, 3)}`
            : fmt(p.cotaSaida ?? p.cotaChegada, 3)
        return (
          <g key={`t${p.noId}`}>
            <line x1={sx(p.x)} x2={sx(p.x)} y1={baseTabela} y2={baseTabela + 4 * ALT_LINHA} stroke={COR.grade} />
            {vert(x, 0, `${p.nome} ${p.tipo}`, COR.pv, true)}
            {vert(x, 1, fmt(p.cotaTerreno, 3))}
            {vert(x, 2, cot)}
            {vert(x, 3, fmt(p.cotaTerreno - p.cotaFundo, 2))}
          </g>
        )
      })}
      {segmentos.map((s) => (
        <g key={`ts${s.trechoId}`}>
          <line x1={sx(s.x1)} x2={sx(s.x1)} y1={baseTabela + 4 * ALT_LINHA} y2={baseTabela + 7 * ALT_LINHA} stroke={COR.grade} />
          {centro(s.x0, s.x1, 4, fmt(s.r.extensao, 2))}
          {centro(s.x0, s.x1, 5, fmt(s.r.declividade, 5))}
          {centro(s.x0, s.x1, 6, String(s.r.diametro))}
        </g>
      ))}

      {/* legenda */}
      <g transform={`translate(${W - DIR - 330},${TOPO + 8})`} fontSize={11} fill={COR.texto2}>
        <rect width={330} height={22} fill="#fff" opacity={0.85} rx={4} />
        <line x1={8} x2={26} y1={11} y2={11} stroke={COR.terreno} strokeWidth={2} />
        <text x={30} y={15}>
          Terreno
        </text>
        <rect x={84} y={5} width={18} height={12} fill="#fff" stroke={COR.tubo} />
        <text x={106} y={15}>
          Tubo
        </text>
        <rect x={146} y={5} width={18} height={12} fill={COR.agua} opacity={0.55} />
        <text x={168} y={15}>
          Lâmina fim{laminaInicio ? ' (escura: início)' : ''}
        </text>
      </g>
    </svg>
  )
}
