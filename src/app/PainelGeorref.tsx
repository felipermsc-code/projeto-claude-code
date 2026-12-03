import type { Transformacao } from '../engine'
import type { AlvoGeorref, LonLat } from './georref'
import { fmt } from './resultado'

export interface EstadoGeorref {
  /** A/B: clicar no desenho; A2/B2: clicar no mapa; pronto: pares completos */
  etapa: 'A' | 'A2' | 'B' | 'B2' | 'pronto'
  a?: { de: LonLat; para?: LonLat }
  b?: { de: LonLat; para?: LonLat }
  alvo: AlvoGeorref
}

const INSTRUCAO: Record<EstadoGeorref['etapa'], string> = {
  A: 'Pino 1: clique num ponto do desenho ou da rede (PV, vértice de rua ou ponto cotado; o clique se ajusta ao ponto mais próximo).',
  A2: 'Pino 1: agora clique no local correspondente no mapa. Use a busca ou arraste o mapa até lá.',
  B: 'Pino 2: clique num segundo ponto do desenho, de preferência longe do primeiro.',
  B2: 'Pino 2: clique no local correspondente no mapa.',
  pronto: '',
}

/** Painel do georreferenciamento por pinos (um par desloca; dois pares deslocam e giram). */
export default function PainelGeorref(props: {
  estado: EstadoGeorref
  transformacao: Transformacao | null
  erro: string | null
  temBase: boolean
  temRede: boolean
  aoMudar: (e: EstadoGeorref) => void
  aoAplicar: () => void
  aoCancelar: () => void
}) {
  const { estado: g, transformacao: t, aoMudar } = props
  const doisPares = !!g.b?.para
  return (
    <div className="painel-georref" role="dialog" aria-label="Georreferenciar">
      <h4>Georreferenciar</h4>
      {props.temBase && props.temRede && (
        <label className="linha">
          <span>Mover</span>
          <select value={g.alvo} onChange={(e) => aoMudar({ etapa: 'A', alvo: e.target.value as AlvoGeorref })}>
            <option value="tudo">DWG importado e rede juntos</option>
            <option value="base">Só o DWG importado</option>
            <option value="rede">Só a rede</option>
          </select>
        </label>
      )}
      {g.etapa !== 'pronto' ? (
        <p className="instrucao">{INSTRUCAO[g.etapa]}</p>
      ) : (
        <>
          <p className="instrucao">
            Confira a prévia tracejada. {doisPares ? 'Deslocamento e rotação pelos dois pares.' : 'Com um par, o desenho só é deslocado (sem girar).'}
          </p>
          {t && (
            <dl className="resumo">
              <dt>Deslocamento</dt>
              <dd>{fmt(t.deslocamento, 2)} m</dd>
              {doisPares && (
                <>
                  <dt>Rotação</dt>
                  <dd>{fmt((t.rotacao * 180) / Math.PI, 3)}°</dd>
                  <dt title="Distância entre os pinos no mapa menos a distância no desenho (a escala é mantida em 1)">Diferença de distância</dt>
                  <dd className={Math.abs(t.discrepancia ?? 0) > 2 ? 'alerta' : ''}>{fmt(t.discrepancia ?? 0, 2)} m</dd>
                </>
              )}
            </dl>
          )}
          {props.erro && <p className="aviso-campo">⚠ {props.erro} Clique em Recomeçar.</p>}
          {t?.discrepancia != null && Math.abs(t.discrepancia) > 2 && (
            <p className="aviso-campo">⚠ As distâncias entre os pinos diferem bastante: confira se os pontos correspondem.</p>
          )}
        </>
      )}
      <div className="botoes">
        {g.etapa === 'pronto' && !doisPares && (
          <button onClick={() => aoMudar({ ...g, etapa: 'B', b: undefined })} title="Segundo par de pinos para girar o desenho">
            Adicionar 2º par (girar)
          </button>
        )}
        {g.etapa === 'pronto' && (
          <button className="primario" onClick={props.aoAplicar} disabled={!t}>
            Aplicar
          </button>
        )}
        {g.etapa !== 'A' && <button onClick={() => aoMudar({ etapa: 'A', alvo: g.alvo })}>Recomeçar</button>}
        <button onClick={props.aoCancelar}>Cancelar</button>
      </div>
    </div>
  )
}
