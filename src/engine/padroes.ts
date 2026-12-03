import { PREMISSAS_PADRAO, type BancoCustos, type PrecoTubo } from './quantitativos'
import type { Material, ParametrosCalculo } from './tipos'

/**
 * Materiais iniciais. n = 0,013 é o valor recomendado pela NBR 9649 para
 * qualquer material; os valores de k são equivalentes aproximados.
 * Todos são editáveis pelo usuário.
 */
export const MATERIAIS_PADRAO: Material[] = [
  {
    id: 'pvc',
    nome: 'PVC (NBR 7362)',
    n: 0.013,
    kMm: 0.6,
    diametros: [100, 150, 200, 250, 300, 350, 400],
    tabelaVala: 'pvc',
  },
  {
    id: 'ceramico',
    nome: 'Cerâmico (NBR 5645)',
    n: 0.013,
    kMm: 1.0,
    diametros: [100, 150, 200, 250, 300, 350, 375, 400, 450],
    tabelaVala: 'ceramico',
  },
  {
    id: 'concreto',
    nome: 'Concreto (NBR 8890)',
    n: 0.013,
    kMm: 1.0,
    diametros: [300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1500],
    tabelaVala: 'concreto',
  },
]

/** Parâmetros iniciais, seguindo NBR 9649 / NBR 14486. */
export const PARAMETROS_PADRAO: ParametrosCalculo = {
  inicio: { populacao: 1500, consumoPerCapita: 200, coeficienteRetorno: 0.8, k1: 1.2, k2: 1.5 },
  fim: { populacao: 2500, consumoPerCapita: 200, coeficienteRetorno: 0.8, k1: 1.2, k2: 1.5 },
  vazaoMinima: 1.5,
  diametroMinimo: 150,
  taxaInfiltracao: 0.0,
  recobrimentoMinimo: 0.9,
  profundidadeMaxima: 4.5,
  tensaoTrativaMinima: 1.0,
  velocidadeMaxima: 5.0,
  degrauMinimo: 0.05,
  degrauMaximo: 0.65,
  declividadeMinimaConstrutiva: 0.0005,
  laminaMaxima: 0.75,
  laminaMaximaAerada: 0.5,
  distanciaMaximaPV: 100,
  alturaBerco: 0,
  metodo: 'manning',
  ajusteRugosidade: 'material',
  materialPadraoId: 'pvc',
}

/**
 * Preços ILUSTRATIVOS, apenas para o programa funcionar de imediato.
 * Devem ser substituídos pelos da tabela de referência do usuário (ex.: SINAPI).
 */
/**
 * Códigos SINAPI padrão (conferidos em buscadorsinapi.com.br, referência
 * out/2026), só onde a unidade do SINAPI coincide com a do programa.
 * Tubo PVC: insumo "TUBO COLETOR DE ESGOTO, PVC, JEI, DN … (NBR 7362)" (m)
 * e composição "ASSENTAMENTO DE TUBO DE PVC PARA REDE COLETORA DE ESGOTO DE
 * PAREDE MACIÇA, DN …, JUNTA ELÁSTICA (NÃO INCLUI FORNECIMENTO)" (m).
 */
const SINAPI_TUBO_PVC: Record<number, [string, string]> = {
  100: ['36365', '90733'],
  150: ['41936', '90734'],
  200: ['41930', '90735'],
  250: ['41931', '90736'],
  300: ['41932', '90737'],
  350: ['41933', '90738'],
  400: ['41934', '90739'],
}

function precosTubos(materiais: Material[]): PrecoTubo[] {
  const fator: Record<string, [number, number]> = { pvc: [0.9, 0.25], ceramico: [0.8, 0.3], concreto: [0.55, 0.3] }
  return materiais.flatMap((m) =>
    m.diametros.map((d) => {
      const [f, a] = fator[m.id] ?? [0.8, 0.3]
      const forn = Math.round(f * Math.pow(d / 10, 1.6))
      // larguras mínimas de vala observadas no programa de referência (PVC)
      const larg: Record<number, number> = m.id === 'pvc' ? { 100: 0.65, 150: 0.8, 200: 0.85 } : {}
      const cod = m.id === 'pvc' ? SINAPI_TUBO_PVC[d] : undefined
      return {
        materialId: m.id,
        diametro: d,
        fornecimento: forn,
        assentamento: Math.round(Math.max(10, a * forn)),
        larguraMinima: larg[d] ?? null,
        codigoFornecimento: cod?.[0] ?? null,
        codigoAssentamento: cod?.[1] ?? null,
      }
    }),
  )
}

export const BANCO_PADRAO: BancoCustos = {
  tubos: precosTubos(MATERIAIS_PADRAO),
  pvs: [
    { sigla: 'PV', descricao: 'Poço de visita', custoPorMetro: 1500 },
    { sigla: 'PI', descricao: 'Poço de inspeção', custoPorMetro: 900 },
    { sigla: 'TL', descricao: 'Terminal de limpeza', custoPorMetro: 400 },
    { sigla: 'CP', descricao: 'Caixa de passagem', custoPorMetro: 600 },
    { sigla: 'TQ', descricao: 'PV com tubo de queda', custoPorMetro: 1900 },
    { sigla: 'TIL', descricao: 'Tubo de inspeção e limpeza', custoPorMetro: 500 },
  ],
  pavimentos: [
    // 97636: DEMOLIÇÃO PARCIAL DE PAVIMENTO ASFÁLTICO, DE FORMA MECANIZADA, SEM REAPROVEITAMENTO (m²)
    { id: 'asfalto', nome: 'Asfáltico', retirada: 25, recomposicao: 110, codigoRetirada: '97636' },
    { id: 'paralelepipedo', nome: 'Paralelepípedo', retirada: 15, recomposicao: 60 },
    { id: 'bloquete', nome: 'Bloco intertravado', retirada: 12, recomposicao: 55 },
    { id: 'concreto', nome: 'Concreto', retirada: 35, recomposicao: 140 },
    { id: 'cimentado', nome: 'Calçada cimentada', retirada: 20, recomposicao: 70, passeio: true },
    { id: 'gramado', nome: 'Gramado', retirada: 0, recomposicao: 15, passeio: true },
    { id: 'sem', nome: 'Sem revestimento', retirada: 0, recomposicao: 0 },
  ],
  escoramentos: [
    { id: 'sem', nome: 'Sem escoramento', classe: 'sem', profMin: 0, profMax: 1.25, custo: 0 },
    { id: 'pontalete', nome: 'Pontaleteamento', classe: 'sem', profMin: 1.25, profMax: 2, custo: 18, codigo: '101572' }, // TIPO PONTALETEAMENTO, PROF. 1,5 A 3,0 M, LARGURA < 1,5 M (m²)
    { id: 'descontinuo', nome: 'Descontínuo', classe: 'descontinuo', profMin: 2, profMax: 3, custo: 30, codigo: '101578' }, // TIPO DESCONTÍNUO, PROF. 1,5 A 3,0 M, LARGURA < 1,5 M
    { id: 'continuo', nome: 'Contínuo', classe: 'descontinuo', profMin: 3, profMax: 4, custo: 45, codigo: '101586' }, // TIPO CONTÍNUO, PROF. 3,0 A 4,5 M, LARGURA < 1,5 M
    { id: 'especial', nome: 'Especial', classe: 'especial', profMin: 4, profMax: 6, custo: 70 },
    { id: 'metalico', nome: 'Metálico-madeira', classe: 'metalico', profMin: 6, profMax: 99, custo: 120 },
    // tipos da tabela da CORSAN (usados quando o critério de vala é CORSAN)
    { id: 'blindagem-leve', nome: 'Blindagem leve', classe: 'descontinuo', profMin: 1.26, profMax: 1.99, custo: 35, codigo: '101602' }, // TIPO BLINDAGEM, PROF. 1,5 A 3,0 M, LARGURA < 1,5 M (execução, não inclui material)
    { id: 'blindagem-pesada', nome: 'Blindagem pesada', classe: 'especial', profMin: 3, profMax: 5.99, custo: 80, codigo: '101604' }, // TIPO BLINDAGEM, PROF. 3,0 A 4,5 M, LARGURA < 1,5 M (execução, não inclui material)
    { id: 'estaca-prancha', nome: 'Estaca-prancha', classe: 'metalico', profMin: 6, profMax: 99, custo: 150 },
  ],
  escavacao: [45, 55, 70, 90],
  reaterro: 35,
  // 93378: REATERRO MECANIZADO DE VALA COM RETROESCAVADEIRA, LARGURA ATÉ 0,8 M, PROFUNDIDADE ATÉ 1,5 M,
  // COM SOLO (SEM SUBSTITUIÇÃO) DE 1ª CATEGORIA, COM COMPACTADOR DE SOLOS DE PERCUSSÃO (m³)
  codigoReaterro: '93378',
  premissas: { ...PREMISSAS_PADRAO },
  servicos: {
    // 93382: REATERRO MANUAL DE VALAS, COM COMPACTADOR DE SOLOS DE PERCUSSÃO (m³)
    leito: { preco: 60, codigo: '93382' },
    envoltoria: { preco: 55, codigo: '93382' },
    // 368 (insumo): AREIA PARA ATERRO - POSTO JAZIDA/FORNECEDOR (RETIRADO NA JAZIDA, SEM TRANSPORTE) (m³)
    materialSelecionado: { preco: 80, codigo: '368' },
    materialReaterro: { preco: 45 },
    subBase: { preco: 120 },
    // 101849: RECOMPOSIÇÃO DE BASE E OU SUB-BASE PARA FECHAMENTO DE VALAS DE BRITA GRADUADA SIMPLES (m³)
    base: { preco: 180, codigo: '101849' },
    botaFora: { preco: 30 },
  },
  bdi: 25,
  pavimentoPadraoId: 'asfalto',
  escoramentoAutomatico: true,
  escoramentoPadraoId: 'sem',
  criterioVala: 'nbr17015',
  soloPadrao: 'argila',
  criterioBotaFora: 'nbr17015',
}

/**
 * Preenche os códigos SINAPI vazios de um banco salvo com os códigos padrão
 * (mesmo tubo, PV, pavimento, escoramento ou serviço). Códigos já
 * informados pelo usuário não são alterados.
 */
// Códigos padrão de versões anteriores que não existem na tabela SINAPI de
// referência do usuário: trocados pelo padrão atual ao abrir o projeto.
const CODIGOS_SUBSTITUIDOS = new Set(['101596'])

export function completarCodigos(b: BancoCustos): BancoCustos {
  const P = BANCO_PADRAO
  const vazio = (c: string | null | undefined) => !c?.trim()
  return {
    ...b,
    tubos: b.tubos.map((t) => {
      const d = P.tubos.find((x) => x.materialId === t.materialId && x.diametro === t.diametro)
      return d
        ? {
            ...t,
            codigoFornecimento: vazio(t.codigoFornecimento) ? (d.codigoFornecimento ?? null) : t.codigoFornecimento,
            codigoAssentamento: vazio(t.codigoAssentamento) ? (d.codigoAssentamento ?? null) : t.codigoAssentamento,
          }
        : t
    }),
    pvs: b.pvs.map((p) => ({ ...p, codigo: vazio(p.codigo) ? (P.pvs.find((x) => x.sigla === p.sigla)?.codigo ?? null) : p.codigo })),
    pavimentos: b.pavimentos.map((p) => {
      const d = P.pavimentos.find((x) => x.id === p.id)
      return {
        ...p,
        codigoRetirada: vazio(p.codigoRetirada) ? (d?.codigoRetirada ?? null) : p.codigoRetirada,
        codigoRecomposicao: vazio(p.codigoRecomposicao) ? (d?.codigoRecomposicao ?? null) : p.codigoRecomposicao,
      }
    }),
    escoramentos: b.escoramentos.map((e) => ({ ...e, codigo: vazio(e.codigo) || CODIGOS_SUBSTITUIDOS.has(e.codigo!) ? (P.escoramentos.find((x) => x.id === e.id)?.codigo ?? null) : e.codigo })),
    codigosEscavacao: [0, 1, 2, 3].map((i) => (vazio(b.codigosEscavacao?.[i]) ? (P.codigosEscavacao?.[i] ?? null) : b.codigosEscavacao![i])),
    codigoReaterro: vazio(b.codigoReaterro) ? (P.codigoReaterro ?? null) : b.codigoReaterro,
    servicos: Object.fromEntries(
      Object.entries({ ...P.servicos, ...b.servicos }).map(([k, v]) => [
        k,
        { ...v, codigo: vazio(v.codigo) ? (P.servicos[k as keyof typeof P.servicos]?.codigo ?? null) : v.codigo },
      ]),
    ) as BancoCustos['servicos'],
  }
}
