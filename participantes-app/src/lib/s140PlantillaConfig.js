// src/lib/s140PlantillaConfig.js — Configuración, paletas y helpers de plantilla S-140

export const S140_PALETAS = {
  actual: {
    id: 'actual',
    label: 'Actual (Institucional)',
    desc: 'Colores vigentes de la guía',
    tb: '#3A7E89',
    smt: '#D58E00',
    vc: '#BE2D11',
    textoGris: '#575A5D',
  },
  clasico: {
    id: 'clasico',
    label: 'Clásico (Anterior)',
    desc: 'Paleta tradicional S-140',
    tb: '#5C5D5F',
    smt: '#C18626',
    vc: '#942926',
    textoGris: '#575A5D',
  },
  monocromo: {
    id: 'monocromo',
    label: 'Escala de grises',
    desc: 'Óptimo para impresión B/N',
    tb: '#3F3F46',
    smt: '#52525B',
    vc: '#27272A',
    textoGris: '#575A5D',
  },
  personalizado: {
    id: 'personalizado',
    label: 'Personalizado',
    desc: 'Colores definidos manualmente',
    tb: '#3A7E89',
    smt: '#D58E00',
    vc: '#BE2D11',
    textoGris: '#575A5D',
  },
}

export const DEFAULT_S140_PLANTILLA = {
  paletaId: 'actual', // 'actual' | 'clasico' | 'monocromo' | 'personalizado'
  coloresPersonalizados: {
    tb: '#3A7E89',
    smt: '#D58E00',
    vc: '#BE2D11',
  },
  mostrarIconosSeccion: true,
  mostrarImagenesEpub: false,
  mostrarImagenAsamblea: true,
  estiloImagenEpub: 'banner', // 'banner' | 'lateral'
  densidad: 'baja', // 'baja' | 'media' | 'densa'
  semanasPorPagina: 'auto', // 'auto' | 1 | 2
  mostrarHorarios: true,
  mostrarDuraciones: true,
  abreviarNombres: true,
  mostrarPieOficial: true,
}

const PALETAS_VALIDAS = new Set(['actual', 'clasico', 'monocromo', 'personalizado'])
const ESTILOS_IMAGEN_VALIDOS = new Set(['banner', 'lateral'])
const DENSIDADES_VALIDAS = new Set(['baja', 'media', 'densa'])

/**
 * Valida y normaliza un color hex `#RRGGBB` en mayúsculas.
 */
export function normalizarHex(val, fallback = '#3A7E89') {
  if (typeof val !== 'string') return fallback
  const limpio = val.trim().toUpperCase()
  if (/^#[0-9A-F]{6}$/.test(limpio)) return limpio
  if (/^[0-9A-F]{6}$/.test(limpio)) return `#${limpio}`
  return fallback
}

/**
 * Normaliza un objeto de configuración de plantilla S-140 fusionándolo con valores por defecto.
 */
export function normalizarPlantillaS140(raw) {
  let obj = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw)
    } catch {
      obj = null
    }
  }
  if (!obj || typeof obj !== 'object') {
    return {
      ...DEFAULT_S140_PLANTILLA,
      coloresPersonalizados: { ...DEFAULT_S140_PLANTILLA.coloresPersonalizados },
    }
  }

  const paletaId = PALETAS_VALIDAS.has(obj.paletaId) ? obj.paletaId : DEFAULT_S140_PLANTILLA.paletaId
  const estiloImagenEpub = ESTILOS_IMAGEN_VALIDOS.has(obj.estiloImagenEpub)
    ? obj.estiloImagenEpub
    : DEFAULT_S140_PLANTILLA.estiloImagenEpub
  const densidad = DENSIDADES_VALIDAS.has(obj.densidad)
    ? obj.densidad
    : DEFAULT_S140_PLANTILLA.densidad

  let semanasPorPagina
  if (obj.semanasPorPagina === 1 || obj.semanasPorPagina === '1') {
    semanasPorPagina = 1
  } else if (obj.semanasPorPagina === 2 || obj.semanasPorPagina === '2') {
    semanasPorPagina = 2
  } else {
    semanasPorPagina = 'auto'
  }

  const cpRaw = obj.coloresPersonalizados && typeof obj.coloresPersonalizados === 'object'
    ? obj.coloresPersonalizados
    : {}

  return {
    paletaId,
    coloresPersonalizados: {
      tb: normalizarHex(cpRaw.tb, DEFAULT_S140_PLANTILLA.coloresPersonalizados.tb),
      smt: normalizarHex(cpRaw.smt, DEFAULT_S140_PLANTILLA.coloresPersonalizados.smt),
      vc: normalizarHex(cpRaw.vc, DEFAULT_S140_PLANTILLA.coloresPersonalizados.vc),
    },
    mostrarIconosSeccion:
      typeof obj.mostrarIconosSeccion === 'boolean'
        ? obj.mostrarIconosSeccion
        : DEFAULT_S140_PLANTILLA.mostrarIconosSeccion,
    mostrarImagenesEpub:
      typeof obj.mostrarImagenesEpub === 'boolean'
        ? obj.mostrarImagenesEpub
        : DEFAULT_S140_PLANTILLA.mostrarImagenesEpub,
    mostrarImagenAsamblea:
      typeof obj.mostrarImagenAsamblea === 'boolean'
        ? obj.mostrarImagenAsamblea
        : DEFAULT_S140_PLANTILLA.mostrarImagenAsamblea,
    estiloImagenEpub,
    densidad,
    semanasPorPagina,
    mostrarHorarios:
      typeof obj.mostrarHorarios === 'boolean'
        ? obj.mostrarHorarios
        : DEFAULT_S140_PLANTILLA.mostrarHorarios,
    mostrarDuraciones:
      typeof obj.mostrarDuraciones === 'boolean'
        ? obj.mostrarDuraciones
        : DEFAULT_S140_PLANTILLA.mostrarDuraciones,
    abreviarNombres:
      typeof obj.abreviarNombres === 'boolean'
        ? obj.abreviarNombres
        : DEFAULT_S140_PLANTILLA.abreviarNombres,
    mostrarPieOficial:
      typeof obj.mostrarPieOficial === 'boolean'
        ? obj.mostrarPieOficial
        : DEFAULT_S140_PLANTILLA.mostrarPieOficial,
  }
}

/**
 * Resuelve los colores activos para CSS (`#RRGGBB`) y OpenXML (`RRGGBB`).
 */
export function resolverColoresPlantilla(plantilla) {
  const tpl = normalizarPlantillaS140(plantilla)
  let tb
  let smt
  let vc
  let textoGris = S140_PALETAS.actual.textoGris

  if (tpl.paletaId === 'personalizado') {
    tb = tpl.coloresPersonalizados.tb
    smt = tpl.coloresPersonalizados.smt
    vc = tpl.coloresPersonalizados.vc
  } else {
    const pal = S140_PALETAS[tpl.paletaId] || S140_PALETAS.actual
    tb = pal.tb
    smt = pal.smt
    vc = pal.vc
    textoGris = pal.textoGris
  }

  return {
    tb,
    smt,
    vc,
    textoGris,
    tbHex: tb.replace('#', ''),
    smtHex: smt.replace('#', ''),
    vcHex: vc.replace('#', ''),
    textoGrisHex: textoGris.replace('#', ''),
  }
}

/**
 * Calcula cuántas semanas deben imprimirse por página física (1 o 2).
 */
export function resolverSemanasPorPagina(plantilla) {
  const tpl = normalizarPlantillaS140(plantilla)
  if (tpl.semanasPorPagina === 1) return 1
  if (tpl.semanasPorPagina === 2) return 2

  if (tpl.densidad === 'densa') return 1
  if (tpl.densidad === 'media' && tpl.mostrarImagenesEpub && tpl.estiloImagenEpub === 'banner') {
    return 1
  }
  return 2
}

/**
 * Compara dos configuraciones de plantilla normalizadas para detectar cambios sin guardar.
 */
export function sonPlantillasIguales(a, b) {
  const na = normalizarPlantillaS140(a)
  const nb = normalizarPlantillaS140(b)
  return (
    na.paletaId === nb.paletaId &&
    na.coloresPersonalizados.tb === nb.coloresPersonalizados.tb &&
    na.coloresPersonalizados.smt === nb.coloresPersonalizados.smt &&
    na.coloresPersonalizados.vc === nb.coloresPersonalizados.vc &&
    na.mostrarIconosSeccion === nb.mostrarIconosSeccion &&
    na.mostrarImagenesEpub === nb.mostrarImagenesEpub &&
    na.mostrarImagenAsamblea === nb.mostrarImagenAsamblea &&
    na.estiloImagenEpub === nb.estiloImagenEpub &&
    na.densidad === nb.densidad &&
    na.semanasPorPagina === nb.semanasPorPagina &&
    na.mostrarHorarios === nb.mostrarHorarios &&
    na.mostrarDuraciones === nb.mostrarDuraciones &&
    na.abreviarNombres === nb.abreviarNombres &&
    na.mostrarPieOficial === nb.mostrarPieOficial
  )
}
