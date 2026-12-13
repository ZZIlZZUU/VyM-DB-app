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
 * Resuelve la escala tipográfica y el espaciado vertical del S-140 en HTML/PDF
 * según semanas por página, densidad y presencia de imágenes EPUB.
 */
export function resolverEscalaS140({ porPagina = 2, densidad = 'baja', tieneImagen = false } = {}) {
  if (porPagina === 1) {
    if (densidad === 'densa') {
      return {
        modo: '1-densa',
        bloqueText: 'text-[13px] leading-[1.28]',
        rowPad: 'py-[2.5px]',
        fechaRowPad: 'pt-[2px] pb-[5px]',
        fechaText: 'text-[14px]',
        capGap: 'ml-5',
        horaText: 'text-[11.5px]',
        tituloText: 'text-[13px] leading-[1.28]',
        duracionText: 'text-[11.5px]',
        rolText: 'text-[10.5px]',
        nombreText: 'text-[13px]',
        nombreParejaText: 'text-[12px]',
        bulletText: 'text-[9px]',
        bannerPad: 'px-2.5 py-[3.5px]',
        bannerText: 'text-[11.5px]',
        bannerIcon: 'w-3.5 h-3.5',
        auditorioText: 'text-[10.5px]',
        sepHeight: 'h-[7px]',
        detalleText: 'text-[10.5px]',
      }
    }

    if (densidad === 'media') {
      return {
        modo: '1-media',
        bloqueText: 'text-[14px] leading-[1.34]',
        rowPad: tieneImagen ? 'py-[3.5px]' : 'py-[5px]',
        fechaRowPad: tieneImagen ? 'pt-[2px] pb-[6px]' : 'pt-[3px] pb-[8px]',
        fechaText: 'text-[15px]',
        capGap: 'ml-6',
        horaText: 'text-[12px]',
        tituloText: 'text-[14px] leading-[1.34]',
        duracionText: 'text-[12px]',
        rolText: 'text-[11px]',
        nombreText: 'text-[14px]',
        nombreParejaText: 'text-[13px]',
        bulletText: 'text-[9.5px]',
        bannerPad: 'px-2.5 py-[4.5px]',
        bannerText: 'text-[12px]',
        bannerIcon: 'w-4 h-4',
        auditorioText: 'text-[11px]',
        sepHeight: tieneImagen ? 'h-[10px]' : 'h-[14px]',
        detalleText: 'text-[11.5px]',
      }
    }

    if (tieneImagen) {
      return {
        modo: '1-baja-img',
        bloqueText: 'text-[14.5px] leading-[1.36]',
        rowPad: 'py-[5.5px]',
        fechaRowPad: 'pt-[3px] pb-[8px]',
        fechaText: 'text-[15.5px]',
        capGap: 'ml-6',
        horaText: 'text-[12.5px]',
        tituloText: 'text-[14.5px] leading-[1.36]',
        duracionText: 'text-[12.5px]',
        rolText: 'text-[11.5px]',
        nombreText: 'text-[14.5px]',
        nombreParejaText: 'text-[13.5px]',
        bulletText: 'text-[10px]',
        bannerPad: 'px-3 py-[5px]',
        bannerText: 'text-[12.5px]',
        bannerIcon: 'w-4 h-4',
        auditorioText: 'text-[11px]',
        sepHeight: 'h-[15px]',
        detalleText: 'text-[12px]',
      }
    }

    return {
      modo: '1-baja',
      bloqueText: 'text-[15px] leading-[1.4]',
      rowPad: 'py-[7.5px]',
      fechaRowPad: 'pt-[4px] pb-[10px]',
      fechaText: 'text-[16px]',
      capGap: 'ml-6',
      horaText: 'text-[13px]',
      tituloText: 'text-[15px] leading-[1.4]',
      duracionText: 'text-[13px]',
      rolText: 'text-[12px]',
      nombreText: 'text-[15px]',
      nombreParejaText: 'text-[14px]',
      bulletText: 'text-[10.5px]',
      bannerPad: 'px-3 py-[6px]',
      bannerText: 'text-[13px]',
      bannerIcon: 'w-4 h-4',
      auditorioText: 'text-[11.5px]',
      sepHeight: 'h-[22px]',
      detalleText: 'text-[12.5px]',
    }
  }

  if (densidad !== 'baja' || tieneImagen) {
    return {
      modo: '2-compacto',
      bloqueText: 'text-[12.5px] leading-[1.22]',
      rowPad: 'py-[1.5px]',
      fechaRowPad: 'pt-[2px] pb-[3.5px]',
      fechaText: 'text-[12.5px]',
      capGap: 'ml-5',
      horaText: 'text-[11px]',
      tituloText: 'text-[12.5px] leading-[1.22]',
      duracionText: 'text-[11px]',
      rolText: 'text-[10px]',
      nombreText: 'text-[12.5px]',
      nombreParejaText: 'text-[11.5px]',
      bulletText: 'text-[8.5px]',
      bannerPad: 'px-2 py-[2px]',
      bannerText: 'text-[11px]',
      bannerIcon: 'w-3.5 h-3.5',
      auditorioText: 'text-[10px]',
      sepHeight: 'h-[4px]',
      detalleText: 'text-[10.5px]',
    }
  }

  return {
    modo: '2-estandar',
    bloqueText: 'text-[12.5px] leading-[1.28]',
    rowPad: 'py-[2.5px]',
    fechaRowPad: 'pt-[3px] pb-[6px]',
    fechaText: 'text-[13px]',
    capGap: 'ml-6',
    horaText: 'text-[11px]',
    tituloText: 'text-[12.5px] leading-[1.28]',
    duracionText: 'text-[11px]',
    rolText: 'text-[10px]',
    nombreText: 'text-[12.5px]',
    nombreParejaText: 'text-[11.5px]',
    bulletText: 'text-[8.5px]',
    bannerPad: 'px-2 py-[3px]',
    bannerText: 'text-[11px]',
    bannerIcon: 'w-3.5 h-3.5',
    auditorioText: 'text-[10px]',
    sepHeight: 'h-[7px]',
    detalleText: 'text-[10.5px]',
  }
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
