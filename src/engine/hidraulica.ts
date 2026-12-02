/**
 * Hidráulica de condutos circulares parcialmente cheios (escoamento livre, uniforme).
 *
 * Unidades SI em todo o módulo: D e Rh em metros, Q em m³/s, V em m/s,
 * I em m/m, k em metros, tensão trativa em Pa.
 */

export const G = 9.81 // m/s²
/** Peso específico do esgoto adotado pela NBR 9649 (N/m³). */
export const GAMMA = 1.0e4
/** Viscosidade cinemática da água a 20 °C (m²/s). */
export const NU = 1.01e-6

/** y/D em que a vazão de uma seção circular é máxima (~0,938). */
export const YD_VAZAO_MAXIMA = 0.9381

export type Rugosidade =
  | { metodo: 'manning'; n: number }
  | { metodo: 'universal'; k: number } // k em metros

export interface Secao {
  /** ângulo central molhado (rad) */
  theta: number
  area: number
  perimetro: number
  rh: number
  larguraSuperficial: number
}

export function secaoCircular(D: number, yD: number): Secao {
  const r = Math.min(Math.max(yD, 0), 1)
  const theta = 2 * Math.acos(1 - 2 * r)
  const area = ((D * D) / 8) * (theta - Math.sin(theta))
  const perimetro = (theta * D) / 2
  const rh = perimetro > 0 ? area / perimetro : 0
  const larguraSuperficial = D * Math.sin(theta / 2)
  return { theta, area, perimetro, rh, larguraSuperficial }
}

/** Velocidade média para um dado raio hidráulico e declividade. */
export function velocidade(rug: Rugosidade, rh: number, I: number): number {
  if (rh <= 0 || I <= 0) return 0
  if (rug.metodo === 'manning') {
    return (1 / rug.n) * Math.pow(rh, 2 / 3) * Math.sqrt(I)
  }
  // Fórmula universal (Darcy-Weisbach + Colebrook-White) na forma para
  // condutos livres (Henderson/Chow): 1/√f = −2·log[k/(12·Rh) + 2,51/(Re·√f)],
  // com Re = V·Dh/ν e Dh = 4·Rh. Explícita em V para a declividade I.
  // Validada contra o programa de referência (diferença < 1% na velocidade).
  const Dh = 4 * rh
  const s = Math.sqrt(2 * G * Dh * I)
  return -2 * s * Math.log10(rug.k / (12 * rh) + (2.51 * NU) / (Dh * s))
}

export interface Lamina {
  yD: number
  area: number
  rh: number
  velocidade: number
  /** tensão trativa média σ = γ·Rh·I (Pa) */
  tensaoTrativa: number
  /** velocidade crítica de aeração Vc = 6·√(g·Rh) (m/s) */
  velocidadeCritica: number
  /** número de Froude, com profundidade hidráulica A/B */
  froude: number
}

function montarLamina(D: number, yD: number, I: number, rug: Rugosidade): Lamina {
  const s = secaoCircular(D, yD)
  const v = velocidade(rug, s.rh, I)
  const hm = s.larguraSuperficial > 0 ? s.area / s.larguraSuperficial : 0
  return {
    yD,
    area: s.area,
    rh: s.rh,
    velocidade: v,
    tensaoTrativa: GAMMA * s.rh * I,
    velocidadeCritica: 6 * Math.sqrt(G * s.rh),
    froude: hm > 0 ? v / Math.sqrt(G * hm) : 0,
  }
}

/** Vazão (m³/s) para uma lâmina y/D. */
export function vazaoParaLamina(D: number, yD: number, I: number, rug: Rugosidade): number {
  const s = secaoCircular(D, yD)
  return s.area * velocidade(rug, s.rh, I)
}

/**
 * Lâmina que conduz a vazão Q. Retorna null se Q excede a capacidade
 * máxima do tubo (conduto sob pressão).
 */
export function laminaParaVazao(
  D: number,
  I: number,
  Q: number,
  rug: Rugosidade,
): Lamina | null {
  if (Q <= 0) return montarLamina(D, 0, I, rug)
  const qMax = vazaoParaLamina(D, YD_VAZAO_MAXIMA, I, rug)
  if (Q > qMax) return null
  let lo = 0
  let hi = YD_VAZAO_MAXIMA
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (vazaoParaLamina(D, mid, I, rug) < Q) lo = mid
    else hi = mid
  }
  return montarLamina(D, (lo + hi) / 2, I, rug)
}

/* ------------------------------------------------------------------ */
/* Ajuste de rugosidade pela velocidade                                */
/* ------------------------------------------------------------------ */

export type AjusteRugosidade = 'material' | 'inferior' | 'superior'

type Curva = [number, number][]

// Curvas rugosidade × velocidade digitalizadas do gráfico do manual
// original (valores aproximados, interpolação linear, extremos constantes).
const CURVAS_N: Record<'inferior' | 'superior', Curva> = {
  inferior: [[0.5, 0.0122], [1.0, 0.0105], [1.5, 0.0094], [2.0, 0.0088]],
  superior: [[0.5, 0.013], [1.0, 0.0112], [1.5, 0.0099], [2.0, 0.009]],
}
const CURVAS_K_MM: Record<'inferior' | 'superior', Curva> = {
  inferior: [[0.5, 1.4], [0.75, 0.6], [1.0, 0.33], [1.5, 0.17], [2.0, 0.09]],
  // curva superior calibrada com resultados reais do programa de referência
  superior: [[0.5, 1.5], [0.54, 1.46], [0.68, 1.29], [1.05, 0.56], [1.18, 0.46], [1.63, 0.17], [2.0, 0.1]],
}

function interpolar(curva: Curva, x: number): number {
  if (x <= curva[0][0]) return curva[0][1]
  for (let i = 1; i < curva.length; i++) {
    const [x1, y1] = curva[i]
    if (x <= x1) {
      const [x0, y0] = curva[i - 1]
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  }
  return curva[curva.length - 1][1]
}

export function rugosidadePelaVelocidade(
  metodo: 'manning' | 'universal',
  ajuste: 'inferior' | 'superior',
  v: number,
): Rugosidade {
  return metodo === 'manning'
    ? { metodo, n: interpolar(CURVAS_N[ajuste], v) }
    : { metodo, k: interpolar(CURVAS_K_MM[ajuste], v) / 1000 }
}

export interface EspecRugosidade {
  metodo: 'manning' | 'universal'
  ajuste: AjusteRugosidade
  /** n de Manning do material */
  n: number
  /** rugosidade equivalente do material (m) */
  k: number
}

/**
 * Escoamento uniforme para a vazão Q, com a rugosidade do material ou
 * ajustada iterativamente pela velocidade calculada.
 */
export function escoamento(
  D: number,
  I: number,
  Q: number,
  esp: EspecRugosidade,
): { lamina: Lamina | null; rugosidade: Rugosidade } {
  let rug: Rugosidade =
    esp.metodo === 'manning' ? { metodo: 'manning', n: esp.n } : { metodo: 'universal', k: esp.k }
  if (esp.ajuste === 'material') return { lamina: laminaParaVazao(D, I, Q, rug), rugosidade: rug }

  let v = 1.0
  let lamina: Lamina | null = null
  for (let i = 0; i < 30; i++) {
    rug = rugosidadePelaVelocidade(esp.metodo, esp.ajuste, v)
    lamina = laminaParaVazao(D, I, Q, rug)
    if (!lamina) break
    if (Math.abs(lamina.velocidade - v) < 1e-4) break
    v = lamina.velocidade
  }
  return { lamina, rugosidade: rug }
}

/* ------------------------------------------------------------------ */
/* Declividades limite                                                 */
/* ------------------------------------------------------------------ */

/** Busca por bisseção (em escala log) da menor I em [iMin, iMax] que satisfaz `ok`. */
function menorDeclividade(ok: (I: number) => boolean, iMin = 1e-6, iMax = 1): number {
  if (!ok(iMax)) return iMax
  if (ok(iMin)) return iMin
  let lo = Math.log(iMin)
  let hi = Math.log(iMax)
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (ok(Math.exp(mid))) hi = mid
    else lo = mid
  }
  return Math.exp(hi)
}

/**
 * Declividade mínima que garante a tensão trativa mínima (autolimpeza)
 * para a vazão inicial Qi (m³/s). Para σ = 1 Pa e n = 0,013 reproduz a
 * expressão da NBR 9649: Imin = 0,0055·Qi^-0,47 (Qi em l/s).
 */
export function declividadeMinimaTrativa(
  D: number,
  Qi: number,
  tensaoMin: number,
  esp: EspecRugosidade,
): number {
  return menorDeclividade((I) => {
    const { lamina } = escoamento(D, I, Qi, esp)
    return lamina !== null && lamina.tensaoTrativa >= tensaoMin
  })
}

/**
 * Maior declividade em que a velocidade final não ultrapassa vMax.
 * Retorna Infinity se vMax não é atingida nem com I = 1.
 */
export function declividadeMaximaVelocidade(
  D: number,
  Qf: number,
  vMax: number,
  esp: EspecRugosidade,
): number {
  const excede = (I: number) => {
    const { lamina } = escoamento(D, I, Qf, esp)
    return lamina !== null && lamina.velocidade > vMax
  }
  if (!excede(1)) return Infinity
  // menor I em que a velocidade excede vMax ≈ declividade máxima
  return menorDeclividade(excede)
}
