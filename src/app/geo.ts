import proj4 from 'proj4'

/** Fuso UTM (SIRGAS 2000) em que o projeto é calculado. */
export interface FusoUTM {
  zona: number
  sul: boolean
}

export function fusoPara(lon: number, lat: number): FusoUTM {
  return { zona: Math.floor((lon + 180) / 6) + 1, sul: lat < 0 }
}

function def(f: FusoUTM) {
  return `+proj=utm +zone=${f.zona}${f.sul ? ' +south' : ''} +ellps=GRS80 +units=m +no_defs`
}

export function paraUTM(f: FusoUTM, lon: number, lat: number): { x: number; y: number } {
  const [x, y] = proj4('EPSG:4326', def(f), [lon, lat])
  return { x, y }
}

export function deUTM(f: FusoUTM, x: number, y: number): { lon: number; lat: number } {
  const [lon, lat] = proj4(def(f), 'EPSG:4326', [x, y])
  return { lon, lat }
}

export function nomeFuso(f: FusoUTM) {
  return `SIRGAS 2000 / UTM ${f.zona}${f.sul ? 'S' : 'N'}`
}
