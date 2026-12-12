import { MESES } from './fechas'
import {
  buildMatrizReworkIndex,
  filtrarRegistrosPorAnio,
  normalizarTipoMatriz,
  ordenarPersonasMatriz,
} from './matrizReworkUtils'

const CROSS_TAB_HEADERS = Object.freeze(['Nombre', ...MESES, 'Total'])

/**
 * Escapa una celda para formato CSV conforme a RFC 4180.
 * @param {any} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
  if (value == null) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Normaliza el parámetro de alcance a uno de: 'Mat' | 'Anc/SM' | 'ambos'.
 * @param {string} alcance
 * @returns {'Mat' | 'Anc/SM' | 'ambos'}
 */
function normalizarAlcance(alcance) {
  if (alcance === 'Mat') return 'Mat'
  if (alcance === 'Anc/SM') return 'Anc/SM'
  return 'ambos'
}

/**
 * Genera el nombre de archivo CSV para la exportación de vista cruzada.
 * @param {'Mat' | 'Anc/SM' | 'ambos'} alcance
 * @param {string} [anio='ALL']
 * @returns {string}
 */
export function generarNombreArchivoVistaCruzada(alcance = 'ambos', anio = 'ALL') {
  const alcanceNorm = normalizarAlcance(alcance)
  const grupo =
    alcanceNorm === 'Mat'
      ? 'matriculados'
      : alcanceNorm === 'Anc/SM'
        ? 'sm_ancianos'
        : 'ambos'

  const anioStr = String(anio || '').trim()
  const sufijoAnio = anioStr && anioStr !== 'ALL' ? anioStr : 'historico'

  return `vista_cruzada_${grupo}_${sufijoAnio}.csv`
}

/**
 * Construye la matriz anual en formato CSV UTF-8 (sin BOM ni colores):
 * - Columnas: Nombre, Enero..Diciembre, Total
 * - Celdas: códigos normalizados separados por " / " en orden cronológico
 * - Incluye todos los participantes (activos e inactivos), ordenados A–Z en cada grupo
 * - En modo 'ambos', coloca primero Matriculados, una fila en blanco y debajo SM/Ancianos
 *
 * @param {Object} params
 * @param {Array} [params.personas=[]]
 * @param {Array} [params.participaciones=[]]
 * @param {'Mat' | 'Anc/SM' | 'ambos'} [params.alcance='ambos']
 * @param {string} [params.anio='ALL']
 * @returns {{
 *   csv: string,
 *   filename: string,
 *   totalFilasPersonas: number,
 *   totalMatriculados: number,
 *   totalAncSm: number,
 *   totalParticipaciones: number,
 * }}
 */
export function construirCSVVistaCruzada({
  personas = [],
  participaciones = [],
  alcance = 'ambos',
  anio = 'ALL',
} = {}) {
  const alcanceNorm = normalizarAlcance(alcance)
  const registrosFiltrados = filtrarRegistrosPorAnio(participaciones, anio)
  const { byClaveMes } = buildMatrizReworkIndex(registrosFiltrados)

  const matriculados = ordenarPersonasMatriz(
    personas.filter(p => p?.lista === 'Mat'),
    'nombre_asc'
  )
  const ancSm = ordenarPersonasMatriz(
    personas.filter(p => p?.lista === 'Anc/SM'),
    'nombre_asc'
  )

  let totalParticipaciones = 0

  const buildPersonaRow = persona => {
    const mesMap = byClaveMes.get(persona.clave)
    let rowTotal = 0

    const monthCells = MESES.map(mesNombre => {
      const recs = mesMap?.get(mesNombre)
      if (!recs || recs.length === 0) return ''
      rowTotal += recs.length
      const joined = recs.map(r => normalizarTipoMatriz(r.tipo) || '?').join(' / ')
      return escapeCsvCell(joined)
    })

    totalParticipaciones += rowTotal

    return [escapeCsvCell(persona.nombre || ''), ...monthCells, String(rowTotal)].join(',')
  }

  const lines = [CROSS_TAB_HEADERS.map(escapeCsvCell).join(',')]
  let totalMatriculados = 0
  let totalAncSm = 0

  if (alcanceNorm === 'Mat') {
    totalMatriculados = matriculados.length
    for (const p of matriculados) {
      lines.push(buildPersonaRow(p))
    }
  } else if (alcanceNorm === 'Anc/SM') {
    totalAncSm = ancSm.length
    for (const p of ancSm) {
      lines.push(buildPersonaRow(p))
    }
  } else {
    totalMatriculados = matriculados.length
    totalAncSm = ancSm.length

    for (const p of matriculados) {
      lines.push(buildPersonaRow(p))
    }

    if (matriculados.length > 0 && ancSm.length > 0) {
      lines.push(new Array(CROSS_TAB_HEADERS.length).fill('').join(','))
    }

    for (const p of ancSm) {
      lines.push(buildPersonaRow(p))
    }
  }

  return {
    csv: lines.join('\n'),
    filename: generarNombreArchivoVistaCruzada(alcanceNorm, anio),
    totalFilasPersonas: totalMatriculados + totalAncSm,
    totalMatriculados,
    totalAncSm,
    totalParticipaciones,
  }
}
