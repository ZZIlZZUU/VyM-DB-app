import { MESES, MESES_ABBR } from './fechas'
import { normalizarTipo } from './asignacionesSugeridas'

export const MES_ABBR_REWORK = MESES_ABBR.map(m => m.charAt(0).toUpperCase() + m.slice(1))
export const MES_CODE_REWORK = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']

export const EMPTY_RECS_REWORK = Object.freeze([])

/**
 * Normaliza cualquier código de BD (`participaciones`) o Programa (`programa_partes`)
 * al código canónico usado en la Matriz Anual Rework.
 */
export function normalizarTipoMatriz(tipo) {
  return normalizarTipo(tipo)
}

/**
 * Catálogo visual y de pesos por tipo de asignación normalizado.
 * Colores diferenciados en modo claro y oscuro para lectura rápida en la cuadrícula.
 */
export const TIPO_META = {
  T: {
    code: 'T',
    label: 'Titular SMT',
    shortLabel: 'Titular',
    peso: 2,
    badgeClass:
      'bg-emerald-500/12 text-emerald-800 border-emerald-500/35 dark:bg-emerald-500/18 dark:text-emerald-300 dark:border-emerald-500/35',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
  },
  A: {
    code: 'A',
    label: 'Asistente SMT',
    shortLabel: 'Asistente',
    peso: 1,
    badgeClass:
      'bg-blue-500/12 text-blue-800 border-blue-500/35 dark:bg-blue-500/18 dark:text-blue-300 dark:border-blue-500/35',
    barClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
  },
  LB: {
    code: 'LB',
    label: 'Lectura Bíblica',
    shortLabel: 'Lectura',
    peso: 1,
    badgeClass:
      'bg-cyan-500/12 text-cyan-800 border-cyan-500/35 dark:bg-cyan-500/18 dark:text-cyan-300 dark:border-cyan-500/35',
    barClass: 'bg-cyan-500',
    dotClass: 'bg-cyan-500',
  },
  DSC: {
    code: 'DSC',
    label: 'Discurso SMT',
    shortLabel: 'Discurso',
    peso: 1,
    badgeClass:
      'bg-yellow-500/14 text-yellow-800 border-yellow-500/40 dark:bg-yellow-500/18 dark:text-yellow-300 dark:border-yellow-500/35',
    barClass: 'bg-yellow-500',
    dotClass: 'bg-yellow-500',
  },
  P: {
    code: 'P',
    label: 'Presidente',
    shortLabel: 'Presidente',
    peso: 1,
    badgeClass:
      'bg-purple-500/12 text-purple-800 border-purple-500/35 dark:bg-purple-500/18 dark:text-purple-300 dark:border-purple-500/35',
    barClass: 'bg-purple-500',
    dotClass: 'bg-purple-500',
  },
  TB: {
    code: 'TB',
    label: 'Tesoros de la Biblia',
    shortLabel: 'Tesoros',
    peso: 1,
    badgeClass:
      'bg-teal-500/12 text-teal-800 border-teal-500/35 dark:bg-teal-500/18 dark:text-teal-300 dark:border-teal-500/35',
    barClass: 'bg-teal-500',
    dotClass: 'bg-teal-500',
  },
  PE: {
    code: 'PE',
    label: 'Perlas Escondidas',
    shortLabel: 'Perlas',
    peso: 1,
    badgeClass:
      'bg-rose-500/12 text-rose-800 border-rose-500/35 dark:bg-rose-500/18 dark:text-rose-300 dark:border-rose-500/35',
    barClass: 'bg-rose-500',
    dotClass: 'bg-rose-500',
  },
  EBC: {
    code: 'EBC',
    label: 'Estudio Bíblico de Congregación',
    shortLabel: 'Est. Bíblico',
    peso: 1,
    badgeClass:
      'bg-orange-500/12 text-orange-800 border-orange-500/35 dark:bg-orange-500/18 dark:text-orange-300 dark:border-orange-500/35',
    barClass: 'bg-orange-500',
    dotClass: 'bg-orange-500',
  },
  LEBC: {
    code: 'LEBC',
    label: 'Lector EBC',
    shortLabel: 'Lector EBC',
    peso: 1,
    badgeClass:
      'bg-pink-500/12 text-pink-800 border-pink-500/35 dark:bg-pink-500/18 dark:text-pink-300 dark:border-pink-500/35',
    barClass: 'bg-pink-500',
    dotClass: 'bg-pink-500',
  },
  VC: {
    code: 'VC',
    label: 'Nuestra Vida Cristiana',
    shortLabel: 'Vida Crist.',
    peso: 1,
    badgeClass:
      'bg-indigo-500/12 text-indigo-800 border-indigo-500/35 dark:bg-indigo-500/18 dark:text-indigo-300 dark:border-indigo-500/35',
    barClass: 'bg-indigo-500',
    dotClass: 'bg-indigo-500',
  },
  NC: {
    code: 'NC',
    label: 'Necesidades de la Congregación',
    shortLabel: 'Nec. Congr.',
    peso: 1,
    badgeClass:
      'bg-red-500/12 text-red-800 border-red-500/35 dark:bg-red-500/18 dark:text-red-300 dark:border-red-500/35',
    barClass: 'bg-red-500',
    dotClass: 'bg-red-500',
  },
  OC: {
    code: 'OC',
    label: 'Oración de Cierre',
    shortLabel: 'Oración',
    peso: 0,
    badgeClass:
      'bg-zinc-500/12 text-zinc-700 border-zinc-400/40 dark:bg-zinc-700/50 dark:text-zinc-300 dark:border-zinc-600/60',
    barClass: 'bg-zinc-400',
    dotClass: 'bg-zinc-400',
  },
  X: {
    code: 'X',
    label: 'Participación general',
    shortLabel: 'General',
    peso: 1,
    badgeClass:
      'bg-amber-500/12 text-amber-800 border-amber-500/35 dark:bg-amber-500/18 dark:text-amber-300 dark:border-amber-500/35',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
  },
}

const FALLBACK_TIPO_META = {
  code: '?',
  label: 'Asignación',
  shortLabel: 'Asignación',
  peso: 1,
  badgeClass:
    'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  barClass: 'bg-zinc-400',
  dotClass: 'bg-zinc-400',
}

/**
 * Devuelve los metadatos visuales y semánticos para cualquier código de tipo.
 */
export function getTipoMeta(tipo) {
  const code = normalizarTipoMatriz(tipo)
  if (!code) return FALLBACK_TIPO_META
  return (
    TIPO_META[code] || {
      ...FALLBACK_TIPO_META,
      code,
      label: code,
      shortLabel: code,
    }
  )
}

export const TIPOS_ORDEN_MAT = ['T', 'A', 'LB', 'DSC', 'LEBC', 'OC', 'X']
export const TIPOS_ORDEN_ANC = ['P', 'TB', 'PE', 'EBC', 'VC', 'NC', 'LEBC', 'DSC', 'LB', 'T', 'A', 'OC', 'X']
export const TIPOS_ORDEN_TODOS = Array.from(new Set([...TIPOS_ORDEN_MAT, ...TIPOS_ORDEN_ANC]))

const TIPOS_PERMITIDOS_MAT_F = ['T', 'A']
const TIPOS_PERMITIDOS_MAT_M = ['T', 'A', 'LB', 'DSC', 'LEBC', 'OC', 'X']
const TIPOS_PERMITIDOS_SM = ['P', 'TB', 'PE', 'EBC', 'LEBC', 'DSC', 'LB', 'T', 'A', 'OC', 'X']
const TIPOS_PERMITIDOS_ANC = ['P', 'TB', 'PE', 'EBC', 'VC', 'NC', 'LEBC', 'DSC', 'LB', 'T', 'A', 'OC', 'X']

/**
 * Devuelve los códigos canónicos permitidos para registrar manualmente según lista, sexo y estatus.
 */
export function getTiposPermitidosRework(persona) {
  if (!persona) return []
  if (persona.lista === 'Mat') {
    return persona.sexo === 'F' ? TIPOS_PERMITIDOS_MAT_F : TIPOS_PERMITIDOS_MAT_M
  }
  return persona.estatus === 'Anciano' ? TIPOS_PERMITIDOS_ANC : TIPOS_PERMITIDOS_SM
}

export function getInitials(nombre) {
  return (nombre || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function extractDayOfMonth(fecha) {
  if (!fecha) return ''
  const m = String(fecha).trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? String(parseInt(m[3], 10)) : ''
}

/**
 * Extrae el año (YYYY) de un registro si tiene fecha ISO válida.
 */
export function getAnioRegistro(r) {
  if (!r?.fecha) return null
  const m = String(r.fecha).trim().match(/^(\d{4})-/)
  return m ? m[1] : null
}

/**
 * Devuelve la lista ordenada descendentemente de años disponibles.
 */
export function getAniosDisponibles(registros = [], anioConfig) {
  const set = new Set()
  const currentYear = String(new Date().getFullYear())
  set.add(currentYear)
  if (anioConfig && /^\d{4}$/.test(String(anioConfig).trim())) {
    set.add(String(anioConfig).trim())
  }
  for (const r of registros) {
    const y = getAnioRegistro(r)
    if (y) set.add(y)
  }
  return Array.from(set).sort((a, b) => Number(b) - Number(a))
}

/**
 * Filtra registros por año ('ALL' devuelve todos; un año YYYY filtra coincidencia exacta).
 */
export function filtrarRegistrosPorAnio(registros = [], anio) {
  if (!anio || anio === 'ALL') return registros
  const target = String(anio)
  return registros.filter(r => getAnioRegistro(r) === target)
}

export const MONTH_WINDOWS = [
  { id: 'full', label: 'Año completo' },
  { id: 's1', label: 'Ene–Jun' },
  { id: 's2', label: 'Jul–Dic' },
  { id: 'last6', label: 'Últimos 6m' },
]

/**
 * Devuelve los índices de meses (0..11) visibles para la ventana seleccionada.
 */
export function getMesIndicesVentana(windowId, currentMonthIdx = new Date().getMonth()) {
  if (windowId === 's1') return [0, 1, 2, 3, 4, 5]
  if (windowId === 's2') return [6, 7, 8, 9, 10, 11]
  if (windowId === 'last6') {
    const safeCurr = Math.min(11, Math.max(0, Number(currentMonthIdx) || 0))
    const start = Math.max(0, safeCurr - 5)
    const indices = []
    for (let i = start; i <= safeCurr; i++) indices.push(i)
    return indices
  }
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
}

function resolverNombreMes(r) {
  if (r?.mes && MESES.includes(r.mes)) return r.mes
  if (r?.fecha) {
    const m = String(r.fecha).trim().match(/^\d{4}-(\d{2})-/)
    if (m) {
      const idx = parseInt(m[1], 10) - 1
      if (idx >= 0 && idx < 12) return MESES[idx]
    }
  }
  return null
}

/**
 * Construye el índice O(1) completo para la Matriz Rework.
 */
export function buildMatrizReworkIndex(registros = []) {
  const byClaveMes = new Map()
  const totalByClave = new Map()
  const totalByMes = new Array(12).fill(0)
  const rawTiposByClave = new Map()

  for (const r of registros) {
    if (!r?.clave) continue
    totalByClave.set(r.clave, (totalByClave.get(r.clave) || 0) + 1)

    const code = normalizarTipoMatriz(r.tipo) || '?'
    let tipoMap = rawTiposByClave.get(r.clave)
    if (!tipoMap) {
      tipoMap = new Map()
      rawTiposByClave.set(r.clave, tipoMap)
    }
    tipoMap.set(code, (tipoMap.get(code) || 0) + 1)

    const mesNombre = resolverNombreMes(r)
    if (!mesNombre) continue

    const mesIdx = MESES.indexOf(mesNombre)
    if (mesIdx >= 0) totalByMes[mesIdx] += 1

    let mesMap = byClaveMes.get(r.clave)
    if (!mesMap) {
      mesMap = new Map()
      byClaveMes.set(r.clave, mesMap)
    }
    let list = mesMap.get(mesNombre)
    if (!list) {
      list = []
      mesMap.set(mesNombre, list)
    }
    list.push(r)
  }

  for (const mesMap of byClaveMes.values()) {
    for (const list of mesMap.values()) {
      if (list.length > 1) {
        list.sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')))
      }
    }
  }

  const tiposCountByClave = new Map()
  for (const [clave, tipoMap] of rawTiposByClave.entries()) {
    const arr = Array.from(tipoMap.entries())
      .map(([code, count]) => ({
        code,
        count,
        barClass: getTipoMeta(code).barClass,
      }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
    tiposCountByClave.set(clave, arr)
  }

  let maxTotalPersona = 0
  for (const count of totalByClave.values()) {
    if (count > maxTotalPersona) maxTotalPersona = count
  }

  const maxTotalMes = totalByMes.reduce((acc, n) => (n > acc ? n : acc), 0)

  return {
    byClaveMes,
    totalByClave,
    totalByMes,
    tiposCountByClave,
    maxTotalPersona,
    maxTotalMes,
  }
}

/**
 * Formatea las asignaciones de una celda para renderizar badges coloreados limpios y tooltip.
 */
export function formatCellBadges(recs = [], maxVisible = 3) {
  if (!Array.isArray(recs) || recs.length === 0) {
    return {
      visible: [],
      overflowCount: 0,
      total: 0,
      tooltipText: '',
    }
  }

  const items = recs.map((r, idx) => {
    const meta = getTipoMeta(r.tipo)
    const day = extractDayOfMonth(r.fecha)
    return {
      id: r.id ?? `${meta.code}-${idx}`,
      code: meta.code,
      label: meta.label,
      shortLabel: meta.shortLabel,
      badgeClass: meta.badgeClass,
      day,
      observaciones: r.observaciones || '',
    }
  })

  const visible = items.slice(0, maxVisible)
  const overflowCount = Math.max(0, items.length - maxVisible)
  const tooltipText = items
    .map(item => `${item.day ? `Día ${item.day} · ` : ''}${item.code} (${item.label})`)
    .join('\n')

  return {
    visible,
    overflowCount,
    total: items.length,
    tooltipText,
  }
}

/**
 * Calcula los KPIs agregados sobre el conjunto de participantes visibles en la pestaña/filtros activos.
 */
export function calcularKpisMatriz(personas = [], totalByClave = new Map(), ultimaParticipacionPorClave = new Map()) {
  const totalPersonas = personas.length
  let conParticipacion = 0
  let sinParticipacion = 0
  let rezagados = 0
  let totalAsignaciones = 0

  for (const p of personas) {
    const count = totalByClave.get(p.clave) || 0
    totalAsignaciones += count
    if (count > 0) {
      conParticipacion += 1
    } else {
      sinParticipacion += 1
    }
    const ult = ultimaParticipacionPorClave?.get(p.clave)
    if (ult?.alertaRezago) {
      rezagados += 1
    }
  }

  const coberturaPct = totalPersonas > 0 ? Math.round((conParticipacion / totalPersonas) * 100) : 0
  const promedioPorPersona = totalPersonas > 0 ? Number((totalAsignaciones / totalPersonas).toFixed(1)) : 0

  return {
    totalPersonas,
    conParticipacion,
    sinParticipacion,
    rezagados,
    coberturaPct,
    totalAsignaciones,
    promedioPorPersona,
  }
}

/**
 * Ordena las filas de participantes según el criterio elegido.
 */
export function ordenarPersonasMatriz(
  personas = [],
  sortBy = 'nombre_asc',
  totalByClave = new Map(),
  ultimaParticipacionPorClave = new Map()
) {
  const copy = [...personas]
  const cmpNombre = (a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')

  if (sortBy === 'carga_asc') {
    return copy.sort((a, b) => {
      const diff = (totalByClave.get(a.clave) || 0) - (totalByClave.get(b.clave) || 0)
      return diff !== 0 ? diff : cmpNombre(a, b)
    })
  }

  if (sortBy === 'carga_desc') {
    return copy.sort((a, b) => {
      const diff = (totalByClave.get(b.clave) || 0) - (totalByClave.get(a.clave) || 0)
      return diff !== 0 ? diff : cmpNombre(a, b)
    })
  }

  if (sortBy === 'rezago_desc') {
    const scoreRezago = clave => {
      const ult = ultimaParticipacionPorClave?.get(clave)
      if (!ult) return 999
      if (ult.mesesSinParticipar === null || ult.mesesSinParticipar === undefined) return 999
      return ult.mesesSinParticipar
    }
    return copy.sort((a, b) => {
      const diff = scoreRezago(b.clave) - scoreRezago(a.clave)
      return diff !== 0 ? diff : cmpNombre(a, b)
    })
  }

  return copy.sort(cmpNombre)
}
