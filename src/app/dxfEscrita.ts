/**
 * Gerador de DXF R12 (AC1009) em texto — o formato mais compatível com
 * AutoCAD, MicroStation, QGIS, LibreCAD, BricsCAD etc.
 */

export class EscritorDxf {
  private camadas = new Map<string, number>()
  private ents: string[] = []
  /** escala do tracejado (LTSCALE) */
  escalaTracejado = 1

  camada(nome: string, cor: number) {
    this.camadas.set(nome, cor)
    return this
  }

  private g(...pares: (string | number)[]) {
    for (let i = 0; i < pares.length; i += 2) {
      const v = pares[i + 1]
      this.ents.push(String(pares[i]), typeof v === 'number' ? fmtNum(v) : v)
    }
  }

  linha(c: string, x1: number, y1: number, x2: number, y2: number, tracejada = false) {
    this.g(0, 'LINE', 8, c)
    if (tracejada) this.g(6, 'DASHED')
    this.g(10, x1, 20, y1, 30, 0, 11, x2, 21, y2, 31, 0)
  }

  polilinha(c: string, pts: [number, number][], z = 0, fechada = false) {
    if (pts.length < 2) return
    this.g(0, 'POLYLINE', 8, c, 66, '1', 10, 0, 20, 0, 30, z, 70, fechada ? '1' : '0')
    for (const [x, y] of pts) this.g(0, 'VERTEX', 8, c, 10, x, 20, y, 30, z)
    this.g(0, 'SEQEND', 8, c)
  }

  circulo(c: string, x: number, y: number, r: number) {
    this.g(0, 'CIRCLE', 8, c, 10, x, 20, y, 30, 0, 40, r)
  }

  ponto(c: string, x: number, y: number, z = 0) {
    this.g(0, 'POINT', 8, c, 10, x, 20, y, 30, z)
  }

  /** alinh: 0 esquerda, 1 centro, 2 direita; valinh: 0 base, 2 meio */
  texto(c: string, x: number, y: number, altura: number, texto: string, rotacaoGraus = 0, alinh = 0, valinh = 0) {
    this.g(0, 'TEXT', 8, c, 10, x, 20, y, 30, 0, 40, altura, 1, texto, 50, rotacaoGraus)
    if (alinh || valinh) this.g(72, String(alinh), 11, x, 21, y, 31, 0, 73, String(valinh))
  }

  /** Triângulo sólido (seta). */
  solido(c: string, a: [number, number], b: [number, number], d: [number, number]) {
    this.g(0, 'SOLID', 8, c, 10, a[0], 20, a[1], 30, 0, 11, b[0], 21, b[1], 31, 0, 12, d[0], 22, d[1], 32, 0, 13, d[0], 23, d[1], 33, 0)
  }

  /** Bytes do arquivo em Windows-1252 (codificação esperada pelo DXF R12). */
  gerar(): Blob {
    const l: string[] = []
    const p = (...xs: (string | number)[]) => xs.forEach((x) => l.push(String(x)))
    p(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1252', 9, '$INSUNITS', 70, 6)
    p(9, '$LTSCALE', 40, fmtNum(this.escalaTracejado), 0, 'ENDSEC')
    p(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 2)
    p(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0')
    p(0, 'LTYPE', 2, 'DASHED', 70, 0, 3, '__ __ __', 72, 65, 73, 2, 40, '2.0', 49, '1.25', 49, '-0.75', 0, 'ENDTAB')
    p(0, 'TABLE', 2, 'LAYER', 70, this.camadas.size)
    for (const [nome, cor] of this.camadas) p(0, 'LAYER', 2, nome, 70, 0, 62, cor, 6, 'CONTINUOUS')
    p(0, 'ENDTAB', 0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, '0.0', 41, '1.0', 50, '0.0', 71, 0, 42, '2.5', 3, 'txt', 4, '', 0, 'ENDTAB')
    p(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')
    l.push(...this.ents)
    p(0, 'ENDSEC', 0, 'EOF')
    const texto = l.join('\r\n') + '\r\n'
    const bytes = new Uint8Array(texto.length)
    for (let i = 0; i < texto.length; i++) {
      const c = texto.charCodeAt(i)
      bytes[i] = c < 256 ? c : c === 0x2013 || c === 0x2014 ? 0x2d : 0x3f // travessões viram hífen
    }
    return new Blob([bytes], { type: 'application/dxf' })
  }
}

function fmtNum(v: number) {
  return Number.isFinite(v) ? (Math.round(v * 10000) / 10000).toString() : '0'
}
