import { PREMISSAS_PADRAO, SERVICOS_REATERRO, type PremissasReaterro } from '../engine'
import { CampoNumero, CampoTexto } from './campos'
import { fmt } from './resultado'
import { useProjeto } from './store'

type Chave = keyof PremissasReaterro
/** [chave, rótulo, em porcentagem] */
const CAMPOS: [Chave, string, boolean][] = [
  ['espessuraPavimento', 'Espessura do pavimento removido/reposto (m)', false],
  ['espessuraBase', 'Espessura de base/BGS a recompor (m)', false],
  ['espessuraSubBase', 'Espessura de sub-base a recompor (m)', false],
  ['camada1', '1ª camada acima da geratriz superior (m)', false],
  ['camada2', '2ª camada acima da geratriz superior (m)', false],
  ['fatorDiametroExterno', 'Fator diâmetro externo / DN', false],
  ['empolamento', 'Fator de empolamento para transporte', false],
  ['reaproveitamentoReaterro', 'Reaproveitamento do solo no reaterro final (%)', true],
  ['soloAptoEnvoltoria', 'Solo escavado apto ao leito/envoltória (%)', true],
  ['fracaoPavimentada', 'Extensão em área pavimentada (%)', true],
  ['dmt', 'Distância de transporte até o bota-fora – DMT (km)', false],
]

const CRITERIOS = [
  'Leito de assentamento em material selecionado, com compactação controlada.',
  'Envoltória lateral em material selecionado em torno do tubo, com compactação cuidadosa, sem deformar ou deslocar o tubo.',
  'Envoltória superior acima da geratriz superior, em duas camadas, com compactação cuidadosa (manual ou adensamento hidráulico).',
  'Reaterro final acima da envoltória, compactado em camadas de no máximo 20 cm, GC ≥ 95% do Proctor Normal (quando não especificado em projeto).',
  'Base de BGS com ≥ 100% da densidade aparente máxima de laboratório; base, sub-base e pavimento recompostos conforme a estrutura da via.',
  'Solo escavado reaproveitado quando tecnicamente adequado; o material inadequado e o excedente seguem para bota-fora (com empolamento).',
  'Escavação pela extensão horizontal; tubo, leito e envoltória pelo comprimento real inclinado.',
]

/** Premissas e preços do reaterro conforme o detalhe de vala da NBR 17015 (tubos flexíveis). */
export default function ReaterroNbr() {
  const banco = useProjeto((s) => s.projeto.banco)
  const berco = useProjeto((s) => s.projeto.parametros.alturaBerco)
  const atualizarBanco = useProjeto((s) => s.atualizarBanco)
  const atualizarParametros = useProjeto((s) => s.atualizarParametros)
  const pr = { ...PREMISSAS_PADRAO, ...banco.premissas }
  const setPr = (k: Chave, v: number | null) => atualizarBanco((b) => ({ ...b, premissas: { ...PREMISSAS_PADRAO, ...b.premissas, [k]: v } }))
  const setServ = (k: string, campo: 'preco' | 'codigo', v: number | string | null) =>
    atualizarBanco((b) => ({ ...b, servicos: { ...b.servicos, [k]: { ...b.servicos[k as keyof typeof b.servicos], [campo]: v } } }))

  return (
    <section>
      <h3>Reaterro e recomposição (NBR 17015 – tubos flexíveis)</h3>
      <div className="reaterro">
        <DetalheVala pr={pr} leito={berco} />
        <div>
          <div className="grade-campos premissas">
            <label className="linha" title="É a altura do berço de Parâmetros → Dados gerais: também aprofunda a vala">
              <span>Espessura do leito de assentamento (m)</span>
              <CampoNumero valor={berco} aoMudar={(v) => v != null && v >= 0 && atualizarParametros({ alturaBerco: v })} rotulo="Espessura do leito" />
            </label>
            <label className="linha" title="Vazio: NBR 17015 (0,15 m por lado na rua, 0,10 m no passeio)">
              <span>Sobrelargura do pavimento por lado (m)</span>
              <CampoNumero valor={pr.sobrelarguraPavimento} anulavel placeholder="NBR 17015" aoMudar={(v) => setPr('sobrelarguraPavimento', v != null && v < 0 ? null : v)} />
            </label>
            {CAMPOS.map(([k, rotulo, pct]) => (
              <label className="linha" key={k}>
                <span>{rotulo}</span>
                <CampoNumero
                  valor={pct ? Math.round((pr[k] as number) * 1000) / 10 : (pr[k] as number)}
                  rotulo={rotulo}
                  aoMudar={(v) => v != null && v >= 0 && setPr(k, pct ? Math.min(v, 100) / 100 : v)}
                />
              </label>
            ))}
          </div>
          {berco === 0 && <p className="aviso-campo">⚠ Leito de assentamento com 0 cm: a NBR 17015 prevê leito de material selecionado sob o tubo (o detalhe usa 5 cm).</p>}
        </div>
      </div>

      <table className="tabela servicos">
        <thead>
          <tr>
            <th>Serviço</th>
            <th>Cód. SINAPI</th>
            <th>Custo (R$)</th>
            <th>Unidade</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="desc">Reaterro final compactado em camadas ≤ 20 cm, GC ≥ 95% PN</td>
            <td>
              <CampoTexto valor={banco.codigoReaterro ?? ''} aoMudar={(v) => atualizarBanco((b) => ({ ...b, codigoReaterro: v.trim() || null }))} />
            </td>
            <td>
              <CampoNumero valor={banco.reaterro} casas={2} aoMudar={(v) => v != null && atualizarBanco((b) => ({ ...b, reaterro: v }))} />
            </td>
            <td>m³</td>
          </tr>
          {SERVICOS_REATERRO.map(([k, nome, unidade]) => (
            <tr key={k}>
              <td className="desc">{nome}</td>
              <td>
                <CampoTexto valor={banco.servicos[k]?.codigo ?? ''} aoMudar={(v) => setServ(k, 'codigo', v.trim() || null)} />
              </td>
              <td>
                <CampoNumero valor={banco.servicos[k]?.preco ?? 0} casas={2} aoMudar={(v) => v != null && setServ(k, 'preco', v)} />
              </td>
              <td>{unidade}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <details className="criterios">
        <summary>Critérios executivos considerados</summary>
        <ul>
          {CRITERIOS.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </details>
    </section>
  )
}

/** Corte esquemático da vala com as camadas e espessuras das premissas (fora de escala). */
function DetalheVala({ pr, leito }: { pr: PremissasReaterro; leito: number }) {
  const cm = (m: number) => fmt(m * 100, 0)
  // alturas em px (esquemáticas, com mínimo para legibilidade)
  const px = (m: number) => (m > 0 ? Math.max(12, m * 160) : 0)
  const camadas: { nome: string; h: number; cor: string; cota: string; padrao?: boolean }[] = [
    { nome: 'Pavimento', h: px(pr.espessuraPavimento), cor: '#3b3b3b', cota: cm(pr.espessuraPavimento) },
    { nome: 'Base (BGS)', h: px(pr.espessuraBase), cor: '#8d8f92', cota: cm(pr.espessuraBase) },
    { nome: 'Sub-base', h: px(pr.espessuraSubBase), cor: '#a9a59b', cota: cm(pr.espessuraSubBase) },
    { nome: 'Reaterro final (GC ≥ 95% PN, camadas ≤ 20 cm)', h: 80, cor: '#c9a77c', cota: 'var.' },
    { nome: 'Envoltória superior – 2ª camada', h: px(pr.camada2), cor: '#e3d0b0', cota: cm(pr.camada2) },
    { nome: 'Envoltória superior – 1ª camada', h: px(pr.camada1), cor: '#e8d8bc', cota: cm(pr.camada1) },
    { nome: 'Envoltória lateral (material selecionado)', h: 44, cor: '#c4c6c8', cota: 'D' },
    { nome: 'Leito de assentamento', h: px(leito), cor: '#d9c9a3', cota: cm(leito) },
  ].filter((c) => c.h > 0)
  const x0 = 46
  const w = 150
  let y = 14
  const total = camadas.reduce((s, c) => s + c.h, 0)
  const H = total + 46
  return (
    <svg className="detalhe-vala" viewBox={`0 0 470 ${H}`} role="img" aria-label="Detalhe esquemático do reaterro da vala">
      {camadas.map((c) => {
        const y0 = y
        y += c.h
        const meio = (y0 + y) / 2
        const lat = c.nome.startsWith('Envoltória lateral')
        return (
          <g key={c.nome}>
            <rect x={x0} y={y0} width={w} height={c.h} fill={c.cor} stroke="#6b6257" strokeWidth={0.6} />
            {lat && <circle cx={x0 + w / 2} cy={meio} r={c.h / 2 - 1} fill="#fff" stroke="#555" strokeWidth={2} />}
            <line x1={x0 - 14} x2={x0 - 6} y1={y0} y2={y0} stroke="#c0392b" />
            <text x={x0 - 10} y={meio + 4} textAnchor="end" fontSize={11} fill="#c0392b">
              {c.cota}
            </text>
            <line x1={x0 + w} x2={x0 + w + 18} y1={meio} y2={meio} stroke="#333" strokeWidth={0.8} />
            <text x={x0 + w + 22} y={meio + 4} fontSize={11} fill="#222">
              {c.nome}
            </text>
          </g>
        )
      })}
      <line x1={x0 - 10} x2={x0 - 10} y1={14} y2={y} stroke="#c0392b" />
      <line x1={x0} x2={x0 + w} y1={y + 12} y2={y + 12} stroke="#c0392b" />
      <text x={x0 + w / 2} y={y + 26} textAnchor="middle" fontSize={11} fill="#c0392b">
        largura da vala (NBR 17015, Tabela B.1)
      </text>
      <text x={4} y={11} fontSize={10} fill="#777">
        cm
      </text>
    </svg>
  )
}
