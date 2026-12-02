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
  },
  {
    id: 'ceramico',
    nome: 'Cerâmico (NBR 5645)',
    n: 0.013,
    kMm: 1.0,
    diametros: [100, 150, 200, 250, 300, 350, 375, 400, 450],
  },
  {
    id: 'concreto',
    nome: 'Concreto (NBR 8890)',
    n: 0.013,
    kMm: 1.0,
    diametros: [300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1500],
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
  alturaBerco: 0.15,
  metodo: 'manning',
  ajusteRugosidade: 'material',
  materialPadraoId: 'pvc',
}
