import { renderToStaticMarkup } from 'react-dom/server'
import { taxasLineares, vazaoMedia, type Orcamento, type ResultadoCalculo } from '../engine'
import { nomeFuso } from './geo'
import { Desenho } from './Perfil'
import { coletores, montarPerfil } from './perfil'
import { fmt, moeda, statusPorTrecho } from './resultado'
import { seloSvg, SIMBOLO_SVG } from './simbolos'
import type { Projeto } from './store'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Memorial descritivo e de cálculo em HTML, para imprimir ou salvar em PDF. */
export function gerarMemorial(p: Projeto, r: ResultadoCalculo, o: Orcamento): string {
  const pr = p.parametros
  const nomeT = new Map(p.rede.trechos.map((t) => [t.id, t]))
  const nomeN = new Map(p.rede.nos.map((n) => [n.id, n.nome]))
  const mat = (id: string) => p.materiais.find((m) => m.id === id)?.nome ?? id
  const tx = taxasLineares(pr, r.extensaoTotal)
  const hoje = new Date().toLocaleDateString('pt-BR')
  const erros = r.observacoes.filter((x) => x.nivel === 'erro').length
  const status = statusPorTrecho(r)

  // resumo por material e diâmetro
  const porDN = new Map<string, number>()
  r.trechos.forEach((t) => porDN.set(`${mat(t.materialId)} DN ${t.diametro}`, (porDN.get(`${mat(t.materialId)} DN ${t.diametro}`) ?? 0) + t.extensaoReal))
  const tipos = new Map<string, number>()
  r.nos.forEach((n) => tipos.set(n.tipoSugerido, (tipos.get(n.tipoSugerido) ?? 0) + 1))
  const profs = r.nos.map((n) => n.profundidade)

  const perfis = coletores(r)
    .map((c) => {
      const perf = montarPerfil(p.rede, r, c, false, mat)
      if (!perf) return ''
      const svg = renderToStaticMarkup(
        <Desenho ref={null} perfil={perf} largura={1000} laminaInicio={false} status={status} selecionado={null} aoClicar={() => {}} titulo={`Coletor ${c}`} />,
      )
      return `<div class="perfil">${svg}</div>`
    })
    .join('')

  const linha = (cels: (string | number)[]) => `<tr>${cels.map((c) => `<td>${typeof c === 'number' ? c : esc(c)}</td>`).join('')}</tr>`
  const ordenados = [...r.trechos].sort((a, b) => a.coletor - b.coletor)

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Memorial – ${esc(p.nome)}</title>
<style>
  @page { size: A4; margin: 15mm 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; color: #111; margin: 0 auto; max-width: 1000px; padding: 16px; }
  h1 { font-size: 18pt; margin: 0 0 4px; } h2 { font-size: 13pt; margin: 22px 0 8px; border-bottom: 1.5px solid #333; padding-bottom: 3px; }
  h3 { font-size: 11pt; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.45; text-align: justify; }
  table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; font-size: 9pt; }
  th, td { border: 1px solid #999; padding: 3px 5px; } th { background: #eee; } td { text-align: right; } td:first-child { text-align: left; }
  table.dados td:last-child { text-align: right; } table.dados td { width: 50%; }
  .larga { font-size: 7.5pt; } .larga td, .larga th { padding: 2px 3px; }
  .formula { font-family: 'Cambria Math', 'Times New Roman', serif; font-size: 11pt; margin: 4px 0 4px 20px; }
  .perfil { page-break-inside: avoid; margin: 10px 0; } .perfil svg { width: 100%; height: auto; }
  .selo { display: flex; align-items: center; gap: 14px; margin-top: 28px; page-break-inside: avoid; }
  .capa .simbolo { width: 34px; height: 34px; float: right; }
  .capa { border-bottom: 3px solid #1d6fd8; padding-bottom: 10px; margin-bottom: 10px; }
  .nota { color: #555; font-size: 9pt; } .erro { color: #b00; } .barra { position: sticky; top: 0; background: #fff; padding: 8px 0; text-align: right; }
  @media print { .barra { display: none; } body { padding: 0; } }
</style></head><body>
<div class="barra"><button onclick="window.print()">Imprimir / salvar em PDF</button></div>
<div class="capa">${SIMBOLO_SVG.replace('<svg ', '<svg class="simbolo" ')}<h1>Memorial descritivo e de cálculo</h1>
<div><b>Rede coletora de esgoto sanitário – ${esc(p.nome)}</b></div>
<div class="nota">Emitido em ${hoje} pelo SANCa${p.fuso ? ` · Coordenadas ${nomeFuso(p.fuso)}` : ''}</div></div>

<h2>1. Objeto</h2>
<p>Este memorial apresenta os critérios, a metodologia e os resultados do dimensionamento hidráulico da rede coletora de esgoto sanitário,
composta por ${r.trechos.length} trechos, ${r.nos.length} poços de visita e singularidades, e extensão total de ${fmt(r.extensaoTotal)} m,
além dos quantitativos e da estimativa de custo das obras.</p>

<h2>2. Normas de referência</h2>
<p>ABNT NBR 9649 – Projeto de redes coletoras de esgoto sanitário; ABNT NBR 14486 – Sistemas enterrados para condução de esgoto sanitário –
Projeto de redes coletoras com tubos de PVC.</p>

<h2>3. Dados de projeto</h2>
<table class="dados"><tr><th></th><th>Início de plano</th><th>Fim de plano</th></tr>
${linha(['População (hab)', fmt(pr.inicio.populacao, 0), fmt(pr.fim.populacao, 0)])}
${linha(['Consumo per capita (l/hab·dia)', fmt(pr.inicio.consumoPerCapita, 1), fmt(pr.fim.consumoPerCapita, 1)])}
${linha(['Coeficiente de retorno C', fmt(pr.inicio.coeficienteRetorno), fmt(pr.fim.coeficienteRetorno)])}
${linha(['Coeficiente K1', '–', fmt(pr.fim.k1)])}
${linha(['Coeficiente K2', fmt(pr.inicio.k2), fmt(pr.fim.k2)])}
${linha(['Vazão doméstica média (l/s)', fmt(vazaoMedia(pr.inicio), 3), fmt(vazaoMedia(pr.fim), 3)])}
${linha(['Taxa de infiltração (l/s·km)', fmt(pr.taxaInfiltracao, 3), fmt(pr.taxaInfiltracao, 3)])}
${linha(['Taxa de contribuição linear (l/s·km)', fmt(tx.inicio, 4), fmt(tx.fim, 4)])}
</table>

<h2>4. Critérios de dimensionamento</h2>
<table class="dados">
${linha(['Vazão mínima de dimensionamento', `${fmt(pr.vazaoMinima)} l/s`])}
${linha(['Diâmetro mínimo', `DN ${pr.diametroMinimo}`])}
${linha(['Lâmina máxima y/D', fmt(pr.laminaMaxima)])}
${linha(['Lâmina máxima quando V > Vc', fmt(pr.laminaMaximaAerada)])}
${linha(['Tensão trativa mínima', `${fmt(pr.tensaoTrativaMinima)} Pa`])}
${linha(['Velocidade máxima', `${fmt(pr.velocidadeMaxima)} m/s`])}
${linha(['Recobrimento mínimo', `${fmt(pr.recobrimentoMinimo)} m`])}
${linha(['Profundidade máxima', `${fmt(pr.profundidadeMaxima)} m`])}
${linha(['Declividade mínima construtiva', `${fmt(pr.declividadeMinimaConstrutiva, 4)} m/m`])}
${linha(['Degrau mínimo / máximo (tubo de queda acima)', `${fmt(pr.degrauMinimo)} / ${fmt(pr.degrauMaximo)} m`])}
${linha(['Distância máxima entre singularidades', `${fmt(pr.distanciaMaximaPV, 0)} m`])}
${linha(['Fórmula de resistência', pr.metodo === 'manning' ? 'Manning' : 'Universal (Colebrook-White)'])}
${linha(['Rugosidade', pr.ajusteRugosidade === 'material' ? 'valor do material' : `ajustada pela velocidade (curva ${pr.ajusteRugosidade})`])}
</table>
<h3>Materiais</h3>
<table><tr><th>Material</th><th>n (Manning)</th><th>k (mm)</th><th>Diâmetros (mm)</th></tr>
${p.materiais.map((m) => linha([m.nome, fmt(m.n, 3), fmt(m.kMm, 2), m.diametros.join(', ')])).join('')}</table>

<h2>5. Metodologia de cálculo</h2>
<p><b>Vazões.</b> A vazão de cada trecho é a soma das vazões de montante, das contribuições pontuais e da contribuição do próprio trecho, obtida pela taxa linear:</p>
<div class="formula">Q<sub>d</sub> = C · P · q / 86 400 &nbsp; (l/s)</div>
<div class="formula">T<sub>x,i</sub> = K2 · Q<sub>d,i</sub> / L + T<sub>i</sub> &nbsp;&nbsp;&nbsp; T<sub>x,f</sub> = K1 · K2 · Q<sub>d,f</sub> / L + T<sub>i</sub></div>
<p>sendo L a extensão total da rede e T<sub>i</sub> a taxa de infiltração. Em cada trecho adota-se como vazão de projeto o maior valor entre a vazão calculada e a vazão mínima.</p>
<p><b>Hidráulica.</b> Escoamento livre em regime uniforme em seção circular parcialmente cheia, com ${
    pr.metodo === 'manning'
      ? 'a fórmula de Manning: <div class="formula">V = (1/n) · R<sub>h</sub><sup>2/3</sup> · I<sup>1/2</sup></div>'
      : 'a fórmula universal com Colebrook-White: <div class="formula">V = −2 √(2 g D<sub>h</sub> I) · log<sub>10</sub>[ k/(12 R<sub>h</sub>) + 2,51 ν / (D<sub>h</sub> √(2 g D<sub>h</sub> I)) ], &nbsp; D<sub>h</sub> = 4 R<sub>h</sub></div>'
  }</p>
<p><b>Autolimpeza.</b> A declividade mínima de cada trecho é a que produz a tensão trativa mínima com a vazão de início de plano:</p>
<div class="formula">σ = γ · R<sub>h</sub> · I ≥ σ<sub>mín</sub>, &nbsp; γ = 10<sup>4</sup> N/m³</div>
<p>(para σ<sub>mín</sub> = 1,0 Pa e n = 0,013, equivale à expressão da NBR 9649: I<sub>mín</sub> = 0,0055 · Q<sub>i</sub><sup>−0,47</sup>).
A declividade máxima é a que leva à velocidade máxima com a vazão de fim de plano.</p>
<p><b>Lâmina e velocidade crítica.</b> A lâmina final não excede ${fmt(pr.laminaMaxima)} D; quando a velocidade final supera a velocidade crítica
<span class="formula">V<sub>c</sub> = 6 √(g R<sub>h</sub>)</span>, a lâmina é limitada a ${fmt(pr.laminaMaximaAerada)} D.</p>
<p><b>Traçado vertical.</b> O coletor é assentado com o recobrimento mínimo, acompanhando o terreno quando sua declividade é suficiente, ou com
a declividade mínima nos demais casos. Nos poços, o tubo de saída tem a geratriz superior concordante com a do tubo de chegada mais baixo; em
terrenos íngremes, a declividade é limitada pela velocidade máxima com degrau no poço, e quedas acima de ${fmt(pr.degrauMaximo)} m recebem tubo de queda.
Adota-se o menor diâmetro comercial que atende a todos os critérios, sem redução de diâmetro para jusante.</p>

<h2>6. Resumo da rede</h2>
<table><tr><th>Tubulação</th><th>Extensão (m)</th></tr>
${[...porDN].map(([k, v]) => linha([k, fmt(v)])).join('')}
${linha(['Total', fmt(r.extensaoTotal)])}</table>
<table><tr><th>Singularidades</th><th>Quantidade</th></tr>${[...tipos].map(([k, v]) => linha([k, v])).join('')}</table>
<p>Profundidade dos poços: mínima ${fmt(Math.min(...profs))} m, média ${fmt(profs.reduce((a, b) => a + b, 0) / Math.max(1, profs.length))} m, máxima ${fmt(Math.max(...profs))} m.</p>

<h2>7. Planilha de dimensionamento</h2>
<table class="larga"><tr><th>Col.</th><th>Trecho</th><th>PV mont.</th><th>PV jus.</th><th>Ext. (m)</th><th>Q ini (l/s)</th><th>Q fim (l/s)</th><th>DN</th><th>I (m/m)</th>
<th>CT mont.</th><th>CT jus.</th><th>CC mont.</th><th>CC jus.</th><th>Prof. mont.</th><th>Prof. jus.</th><th>y/D fim</th><th>V fim (m/s)</th><th>Vc (m/s)</th><th>σ (Pa)</th></tr>
${ordenados
  .map((t) => {
    const tr = nomeT.get(t.trechoId)!
    return linha([
      String(t.coletor),
      tr.nome,
      nomeN.get(tr.noMontante) ?? '',
      nomeN.get(tr.noJusante) ?? '',
      fmt(t.extensao),
      fmt(t.vazaoProjetoInicio, 3),
      fmt(t.vazaoProjetoFim, 3),
      String(t.diametro),
      fmt(t.declividade, 5),
      fmt(t.cotaTerrenoMontante, 3),
      fmt(t.cotaTerrenoJusante, 3),
      fmt(t.cotaColetorMontante, 3),
      fmt(t.cotaColetorJusante, 3),
      fmt(t.profundidadeMontante),
      fmt(t.profundidadeJusante),
      fmt(t.laminaFim),
      fmt(t.velocidadeFim),
      fmt(t.velocidadeCritica),
      fmt(t.tensaoTrativaInicio),
    ])
  })
  .join('')}</table>
<p class="nota">CT: cota do terreno · CC: cota do coletor (geratriz inferior) · Q: vazões de projeto · σ: tensão trativa no início de plano.</p>

<h2>8. Verificações</h2>
${
  r.observacoes.length
    ? `<p${erros ? ' class="erro"' : ''}>${erros ? `Há ${erros} erro(s) a corrigir antes da emissão final.` : 'Avisos registrados no dimensionamento:'}</p>
<ul>${r.observacoes.map((x) => `<li${x.nivel === 'erro' ? ' class="erro"' : ''}>${esc(x.mensagem)}</li>`).join('')}</ul>`
    : '<p>Todos os trechos atendem aos critérios de dimensionamento adotados.</p>'
}

<h2>9. Perfis longitudinais</h2>
${perfis}

<h2>10. Estimativa de custo</h2>
<table><tr><th>Descrição</th><th>Quant.</th><th>Un.</th><th>Custo unit.</th><th>Total</th></tr>
${o.itens.map((i) => linha([i.descricao, fmt(i.quantidade), i.unidade, moeda(i.custoUnitario), moeda(i.total)])).join('')}
${linha(['Custo direto', '', '', '', moeda(o.custoDireto)])}
${linha([`BDI (${fmt(p.banco.bdi, 1)}%)`, '', '', '', moeda(o.bdi)])}
${linha(['Total', '', '', '', moeda(o.total)])}</table>
<p class="nota">Preços conforme o banco de custos do projeto. Larguras de vala por diâmetro, profundidade e tipo de escoramento; escavação com uma composição por trecho, pela profundidade média e pela largura da vala.</p>

<div class="selo">${seloSvg(hoje)}<div class="nota">Documento gerado pelo SANCa em ${hoje}.<br>Os cálculos devem ser conferidos pelo responsável técnico.</div></div>
</body></html>`
}
