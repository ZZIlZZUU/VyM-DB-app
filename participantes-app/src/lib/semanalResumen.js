import {
  MESES_ABBR,
  addDaysIso,
  formatFechaLegible,
  formatRangoSemanaPrograma,
  getHoyLocalIso,
  getImpactoEventoSemana,
} from './fechas'
import {
  SECCION_LABEL,
  TIPO_LABEL,
  calcularEstadoSemana,
  getEventoParaSemana,
} from './conflictosRotacion'
import { mapearHorariosPartesSemana } from './horarios'

const SECCIONES_ORDEN = ['APERTURA', 'TB', 'SMT', 'VC', 'CIERRE']

function diffDiasIso(fromIso, toIso) {
  if (!fromIso || !toIso) return 0
  const [y1, m1, d1] = String(fromIso).slice(0, 10).split('-').map(Number)
  const [y2, m2, d2] = String(toIso).slice(0, 10).split('-').map(Number)
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0
  const t1 = Date.UTC(y1, m1 - 1, d1)
  const t2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((t2 - t1) / 86400000)
}

function formatRangoCortoSemana(mondayIso, sundayIso) {
  if (!mondayIso || !sundayIso) return ''
  const [, m1, d1] = String(mondayIso).slice(0, 10).split('-').map(Number)
  const [, m2, d2] = String(sundayIso).slice(0, 10).split('-').map(Number)
  if (!m1 || !d1 || !m2 || !d2) return `${mondayIso} – ${sundayIso}`
  const mes1 = MESES_ABBR[m1 - 1] || ''
  const mes2 = MESES_ABBR[m2 - 1] || ''
  if (m1 === m2) {
    return `${d1}–${d2} ${mes1}`
  }
  return `${d1} ${mes1}–${d2} ${mes2}`
}

function getPersonaNombre(personas, clave) {
  if (!clave) return ''
  return (personas || []).find(p => p.clave === clave)?.nombre || clave
}

function resolverParticipanteParte({
  parte,
  asigP,
  asigA,
  personas,
  nombrePresidente,
  impacto,
}) {
  const esVisita = Boolean(impacto?.esVisita)
  const nombreVisitante =
    impacto?.nombreVisitante || 'Orador visitante'

  if (parte.tipo_asignacion === 'ORACION' || parte.tipo_asignacion === 'CONCLU') {
    return nombrePresidente || 'Presidente'
  }

  if (esVisita && parte.tipo_asignacion === 'EBC_CON') {
    return `${nombreVisitante} (Visitante)`
  }

  if (esVisita && parte.tipo_asignacion === 'LEBC') {
    return null
  }

  if (
    esVisita &&
    (parte.tipo_asignacion === 'ORACION_C' || parte.tipo_asignacion === 'OC') &&
    impacto?.oracionVisitante !== false
  ) {
    return `${nombreVisitante} (Visitante)`
  }

  const nombreP = getPersonaNombre(personas, asigP?.clave)
  const nombreA = getPersonaNombre(personas, asigA?.clave)
  if (nombreP && nombreA) return `${nombreP} / ${nombreA}`
  if (nombreP) return nombreP
  return 'Sin asignar'
}

/**
 * Genera un resumen en texto plano listo para compartir por WhatsApp o correo
 * a partir de los datos de una semana del programa.
 */
export function generarResumenTextoSemana({
  semana,
  partes = [],
  asignaciones = [],
  personas = [],
  eventos = [],
  config = null,
}) {
  if (!semana) return ''

  const congregacion = config?.nombreCongregacion || 'Congregación'
  const rango = formatRangoSemanaPrograma(semana.fecha_inicio, semana.fecha_fin)
  const impacto = getImpactoEventoSemana(
    semana,
    eventos,
    config?.diaReunionEntreSemana,
    config?.diaReunionFinSemana
  )

  const lineas = [
    `*${congregacion}* — Programa semanal`,
    `Semana: ${rango}`,
  ]

  if (semana.capitulo_biblico) {
    lineas.push(`Lectura bíblica: ${semana.capitulo_biblico}`)
  }

  if (impacto?.esDesplazada && impacto.fechaEfectiva) {
    const horaTxt = impacto.horaEfectiva ? ` a las ${impacto.horaEfectiva} hrs` : ''
    lineas.push(
      `Reunión desplazada al ${formatFechaLegible(impacto.fechaEfectiva, true)}${horaTxt}`
    )
  }

  if (impacto?.cancelaEntreSemana) {
    lineas.push('')
    lineas.push(`*${impacto.tituloEvento}*`)
    if (impacto.descripcion) {
      lineas.push(impacto.descripcion)
    } else {
      lineas.push('Sin reunión ordinaria de entre semana.')
    }
    return lineas.join('\n')
  }

  if (impacto?.esVisita) {
    lineas.push(
      `Evento especial: ${impacto.tituloEvento} (${impacto.nombreVisitante})`
    )
  }

  const canciones = [
    semana.cancion_apertura ? `Apertura ${semana.cancion_apertura}` : null,
    semana.cancion_vc ? `Vida Cristiana ${semana.cancion_vc}` : null,
    semana.cancion_cierre ? `Cierre ${semana.cancion_cierre}` : null,
  ].filter(Boolean)

  if (canciones.length > 0) {
    lineas.push(`Canciones: ${canciones.join(' · ')}`)
  }

  const partesSem = (partes || []).filter(p => p.semana_id === semana.id)
  const mapaHoras = mapearHorariosPartesSemana(
    {
      ...semana,
      hora_efectiva: impacto?.horaEfectiva,
    },
    partesSem,
    config
  )

  const partePresidente = partesSem.find(p => p.tipo_asignacion === 'P')
  const asigPresidente = partePresidente
    ? (asignaciones || []).find(
        a => a.parte_id === partePresidente.id && a.rol === 'principal'
      )
    : null
  const nombrePresidente = getPersonaNombre(personas, asigPresidente?.clave)

  for (const seccion of SECCIONES_ORDEN) {
    const partesSeccion = partesSem
      .filter(p => p.seccion === seccion && p.tipo_asignacion !== 'SMT_VACIO')
      .sort((a, b) => (a.numero_parte || 0) - (b.numero_parte || 0))

    if (partesSeccion.length === 0) continue

    const filasSeccion = []
    for (const parte of partesSeccion) {
      const asigP = (asignaciones || []).find(
        a => a.parte_id === parte.id && a.rol === 'principal'
      )
      const asigA = (asignaciones || []).find(
        a => a.parte_id === parte.id && a.rol === 'ayudante'
      )

      const responsable = resolverParticipanteParte({
        parte,
        asigP,
        asigA,
        personas,
        nombrePresidente,
        impacto,
      })
      if (responsable === null) continue

      const hora = mapaHoras[parte.id]
      const horaPrefijo = hora ? `[${hora}] ` : ''
      const tituloBase =
        impacto?.esVisita && parte.tipo_asignacion === 'EBC_CON'
          ? 'Discurso de servicio'
          : parte.titulo || TIPO_LABEL[parte.tipo_asignacion] || parte.tipo_asignacion
      const dur =
        impacto?.esVisita && parte.tipo_asignacion === 'EBC_CON'
          ? 30
          : parte.duracion_min
      const durTexto = dur ? ` (${dur} min)` : ''
      filasSeccion.push(`- ${horaPrefijo}${tituloBase}${durTexto}: ${responsable}`)
    }

    if (filasSeccion.length > 0) {
      lineas.push('')
      lineas.push(`*${SECCION_LABEL[seccion] || seccion}*`)
      lineas.push(...filasSeccion)
    }
  }

  return lineas.join('\n')
}

function findEventoEnRango(eventos = [], startIso, endIso) {
  if (!Array.isArray(eventos) || eventos.length === 0) return null
  return (
    eventos.find(e => {
      if (!e) return false
      if (e.tipo_evento === 'asamblea_regional') {
        const start = String(e.fecha_efectiva || e.fecha_original || '').slice(0, 10)
        if (!start) return false
        const dias = [start, addDaysIso(start, 1), addDaysIso(start, 2)]
        return dias.some(d => d >= startIso && d <= endIso)
      }
      const fOrig = String(e.fecha_original || '').slice(0, 10)
      const fEfec = String(e.fecha_efectiva || '').slice(0, 10)
      if (fOrig && fOrig >= startIso && fOrig <= endIso) return true
      if (fEfec && fEfec >= startIso && fEfec <= endIso) return true
      return false
    }) || null
  )
}

function matchSemanaEnRango(lista = [], mondayIso, sundayIso) {
  if (!Array.isArray(lista) || lista.length === 0) return null
  const exacta = lista.find(
    s =>
      String(s?.fecha_inicio || '').slice(0, 10) === mondayIso ||
      String(s?.fecha_fin || '').slice(0, 10) === sundayIso
  )
  if (exacta) return exacta

  return (
    lista.find(s => {
      const ini = String(s?.fecha_inicio || '').slice(0, 10)
      const fin = String(s?.fecha_fin || '').slice(0, 10)
      if (!ini || !fin) return false
      return ini <= sundayIso && fin >= mondayIso
    }) || null
  )
}

/**
 * Agrupa la cuadrícula mensual (múltiplo de 7 días, Lunes a Domingo) en filas semanales
 * vinculadas con `programa_semanas`, semanas virtuales y estado S-140.
 */
export function agruparGridEnSemanas({
  diasGrid = [],
  semanas = [],
  semanasUnificadas = [],
  eventos = [],
  partes = [],
  asignaciones = [],
  historial = [],
  config = null,
  personas = [],
  hoyIso = getHoyLocalIso(),
}) {
  if (!Array.isArray(diasGrid) || diasGrid.length === 0) return []

  const virtuales = (semanasUnificadas || []).filter(s => s?.isVirtual)
  const filas = []

  for (let i = 0; i < diasGrid.length; i += 7) {
    const dias = diasGrid.slice(i, i + 7)
    if (dias.length === 0) continue

    const mondayIso = dias[0]?.iso || ''
    const sundayIso = dias[dias.length - 1]?.iso || mondayIso
    const semanaPrograma = matchSemanaEnRango(semanas, mondayIso, sundayIso)
    const semanaFallback = semanaPrograma
      ? null
      : matchSemanaEnRango(virtuales, mondayIso, sundayIso)

    const semanaRef = semanaPrograma || semanaFallback
    let estado = null
    let evento
    let impacto

    if (semanaPrograma) {
      const partesSem = (partes || []).filter(p => p.semana_id === semanaPrograma.id)
      const asigSem = (asignaciones || []).filter(a =>
        partesSem.some(p => p.id === a.parte_id)
      )
      estado = calcularEstadoSemana(
        semanaPrograma,
        partesSem,
        asigSem,
        historial,
        eventos,
        config,
        personas
      )
      evento = getEventoParaSemana(semanaPrograma, eventos)
      impacto = getImpactoEventoSemana(
        semanaPrograma,
        eventos,
        config?.diaReunionEntreSemana,
        config?.diaReunionFinSemana
      )
    } else {
      const semSintetica = semanaFallback || {
        id: `grid_${mondayIso}`,
        fecha_inicio: mondayIso,
        fecha_fin: sundayIso,
      }
      evento = findEventoEnRango(eventos, mondayIso, sundayIso)
      impacto = getImpactoEventoSemana(
        semSintetica,
        eventos,
        config?.diaReunionEntreSemana,
        config?.diaReunionFinSemana
      )
    }

    filas.push({
      id: mondayIso,
      mondayIso,
      sundayIso,
      rangoCorto: formatRangoCortoSemana(mondayIso, sundayIso),
      dias,
      semanaPrograma,
      semanaFallback,
      semanaRef,
      tieneEpub: Boolean(semanaPrograma),
      estado,
      evento,
      impacto,
      esSemanaActual: Boolean(hoyIso && hoyIso >= mondayIso && hoyIso <= sundayIso),
    })
  }

  return filas
}

/**
 * Ordena cronológicamente los eventos y los separa en próximos y pasados
 * con etiquetas relativas de tiempo.
 */
export function clasificarEventosAgenda(eventos = [], hoyIso = getHoyLocalIso()) {
  const validos = (Array.isArray(eventos) ? eventos : []).filter(Boolean)

  const enriquecidos = validos
    .map(evt => {
      const startIso = String(evt.fecha_efectiva || evt.fecha_original || '').slice(0, 10)
      const endIso =
        evt.tipo_evento === 'asamblea_regional' && startIso
          ? addDaysIso(startIso, 2)
          : startIso

      if (!startIso) {
        return {
          evt,
          startIso: '',
          endIso: '',
          diasRestantes: null,
          etiquetaRelativa: 'Sin fecha',
          esProximo: true,
        }
      }

      const diasInicio = diffDiasIso(hoyIso, startIso)
      const diasFin = diffDiasIso(hoyIso, endIso)
      const esProximo = diasFin >= 0

      let etiquetaRelativa
      if (diasInicio === 0) {
        etiquetaRelativa = 'Hoy'
      } else if (diasInicio < 0 && diasFin >= 0) {
        etiquetaRelativa = 'En curso'
      } else if (diasInicio === 1) {
        etiquetaRelativa = 'Mañana'
      } else if (diasInicio > 1 && diasInicio < 14) {
        etiquetaRelativa = `En ${diasInicio} días`
      } else if (diasInicio >= 14) {
        const semanas = Math.round(diasInicio / 7)
        etiquetaRelativa = semanas === 1 ? 'En 1 sem' : `En ${semanas} sem`
      } else if (diasInicio === -1) {
        etiquetaRelativa = 'Ayer'
      } else {
        const abs = Math.abs(diasInicio)
        etiquetaRelativa = abs < 30 ? `Hace ${abs} días` : formatFechaLegible(startIso, true)
      }

      return {
        evt,
        startIso,
        endIso,
        diasRestantes: diasInicio,
        etiquetaRelativa,
        esProximo,
      }
    })

  const proximos = enriquecidos
    .filter(item => item.esProximo)
    .sort((a, b) => {
      if (!a.startIso) return 1
      if (!b.startIso) return -1
      return a.startIso.localeCompare(b.startIso)
    })

  const pasados = enriquecidos
    .filter(item => !item.esProximo)
    .sort((a, b) => b.startIso.localeCompare(a.startIso))

  return { proximos, pasados }
}
