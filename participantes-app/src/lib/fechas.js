// src/lib/fechas.js — Utilidades centralizadas para formateo de fechas legibles

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export const MESES_ABBR = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
]

export const MESES_CORTOS = MESES_ABBR

/**
 * Obtiene la preferencia del formato de fecha del usuario:
 * - 'dd/mm/yyyy' (por defecto)
 * - 'dd mmm yyyy'
 * @returns {string}
 */
export function getPrefFormatoFecha() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem) {
      return localStorage.getItem('pref_formato_fecha') || 'dd/mm/yyyy'
    }
  } catch {
    // ignore
  }
  return 'dd/mm/yyyy'
}

/**
 * Formatea una fecha según la preferencia activa o el formato especificado:
 * - 'dd/mm/yyyy': "26/10/2026"
 * - 'dd mmm yyyy': "26 oct 2026"
 * @param {string|Date} fechaStr
 * @param {string} [formatoOverride]
 * @returns {string}
 */
export function formatFecha(fechaStr, formatoOverride) {
  if (!fechaStr) return ''
  const str = String(fechaStr).trim().slice(0, 10)
  const partes = str.split('-')
  if (partes.length < 3) return fechaStr

  const anio = parseInt(partes[0], 10)
  const mesNum = partes[1].padStart(2, '0')
  const mesIndex = parseInt(partes[1], 10) - 1
  const diaNum = partes[2].padStart(2, '0')
  const dia = parseInt(partes[2], 10)

  if (isNaN(anio) || isNaN(mesIndex) || isNaN(dia)) return fechaStr

  const formato = formatoOverride || getPrefFormatoFecha()

  if (formato === 'dd mmm yyyy') {
    const mesAbbr = MESES_ABBR[mesIndex] || ''
    return `${dia} ${mesAbbr} ${anio}`
  }

  // Por defecto 'dd/mm/yyyy'
  return `${diaNum}/${mesNum}/${anio}`
}

/**
 * Convierte "2026-10-26" a "26 oct 2026" (o según preferencia si no se fuerza legible)
 * @param {string|Date} fechaStr 
 * @param {boolean} [forceLegible=false] Si es true, siempre retorna "26 oct 2026"
 * @returns {string}
 */
export function formatFechaLegible(fechaStr, forceLegible = false) {
  if (!fechaStr) return ''
  const str = String(fechaStr).trim().slice(0, 10)
  const partes = str.split('-')
  if (partes.length < 3) return fechaStr

  const anio = parseInt(partes[0], 10)
  const mesIndex = parseInt(partes[1], 10) - 1
  const dia = parseInt(partes[2], 10)

  if (isNaN(anio) || isNaN(mesIndex) || isNaN(dia)) return fechaStr

  if (forceLegible) {
    const mesAbbr = MESES_ABBR[mesIndex] || ''
    return `${dia} ${mesAbbr} ${anio}`
  }

  return formatFecha(fechaStr)
}

/**
 * Convierte "2025-09-01" a "Lunes 1 sep 2025" (o "Lunes 01/09/2025")
 * @param {string|Date} fechaStr 
 * @returns {string}
 */
export function formatFechaConDia(fechaStr) {
  if (!fechaStr) return ''
  const str = String(fechaStr).trim().slice(0, 10)
  const partes = str.split('-')
  if (partes.length < 3) return fechaStr

  const anio = parseInt(partes[0], 10)
  const mesIndex = parseInt(partes[1], 10) - 1
  const dia = parseInt(partes[2], 10)

  if (isNaN(anio) || isNaN(mesIndex) || isNaN(dia)) return fechaStr

  const d = new Date(anio, mesIndex, dia)
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const diaSemana = dias[d.getDay()] || ''

  const pref = getPrefFormatoFecha()
  if (pref === 'dd mmm yyyy') {
    const mesAbbr = MESES_ABBR[mesIndex] || ''
    return `${diaSemana} ${dia} ${mesAbbr} ${anio}`
  }

  const mesNum = partes[1].padStart(2, '0')
  const diaNum = partes[2].padStart(2, '0')
  return `${diaSemana} ${diaNum}/${mesNum}/${anio}`
}

/**
 * Convierte "2026-10-26" y "2026-11-01" a:
 * "26 oct 2026 al 1 nov 2026" o "26/10/2026 al 01/11/2026"
 * @param {string} fechaInicio 
 * @param {string} fechaFin 
 * @returns {string}
 */
export function formatRangoSemanaLegible(fechaInicio, fechaFin) {
  if (!fechaInicio && !fechaFin) return ''
  if (!fechaFin) return formatFecha(fechaInicio)
  if (!fechaInicio) return formatFecha(fechaFin)
  return `${formatFecha(fechaInicio)} al ${formatFecha(fechaFin)}`
}

/**
 * Formato de Programa S-140 (sin año):
 * - Mismo mes: "7 - 13 de Septiembre"
 * - Entre 2 meses: "28 de Septiembre - 4 de Octubre"
 * @param {string} fechaInicio 
 * @param {string} fechaFin 
 * @returns {string}
 */
export function formatRangoSemanaPrograma(fechaInicio, fechaFin) {
  if (!fechaInicio && !fechaFin) return ''
  const strIni = String(fechaInicio || '').trim().slice(0, 10)
  const strFin = String(fechaFin || '').trim().slice(0, 10)

  const pIni = strIni.split('-')
  const pFin = strFin.split('-')

  if (pIni.length < 3 && pFin.length < 3) return `${fechaInicio} - ${fechaFin}`

  if (pFin.length < 3) {
    const d = parseInt(pIni[2], 10)
    const m = MESES[parseInt(pIni[1], 10) - 1] || ''
    return `${d} de ${m}`
  }
  if (pIni.length < 3) {
    const d = parseInt(pFin[2], 10)
    const m = MESES[parseInt(pFin[1], 10) - 1] || ''
    return `${d} de ${m}`
  }

  const dIni = parseInt(pIni[2], 10)
  const mIndexIni = parseInt(pIni[1], 10) - 1
  const mIni = MESES[mIndexIni] || ''

  const dFin = parseInt(pFin[2], 10)
  const mIndexFin = parseInt(pFin[1], 10) - 1
  const mFin = MESES[mIndexFin] || ''

  if (isNaN(dIni) || isNaN(dFin)) return `${fechaInicio} - ${fechaFin}`

  if (mIndexIni === mIndexFin) {
    return `${dIni} - ${dFin} de ${mIni}`
  }

  return `${dIni} de ${mIni} - ${dFin} de ${mFin}`
}

/**
 * Convierte "2026-10-26" a "26 oct"
 * @param {string} fechaStr 
 * @returns {string}
 */
export function formatFechaSinAnio(fechaStr) {
  if (!fechaStr) return ''
  const str = String(fechaStr).trim().slice(0, 10)
  const partes = str.split('-')
  if (partes.length < 3) return fechaStr

  const mesIndex = parseInt(partes[1], 10) - 1
  const dia = parseInt(partes[2], 10)

  if (isNaN(mesIndex) || isNaN(dia)) return fechaStr

  const mesAbbr = MESES_ABBR[mesIndex] || ''
  return `${dia} ${mesAbbr}`
}

/**
 * Convierte "2026-10-26" a formato corto
 * @param {string} fechaStr 
 * @returns {string}
 */
export function formatFechaCorta(fechaStr) {
  return formatFecha(fechaStr)
}

/**
 * Convierte un ISO timestamp o fecha (ej: "2025-09-01T14:30:00Z") a fecha y hora legible:
 * Respetando la preferencia del usuario:
 * - 'dd mmm yyyy': "1 sep 2025, 14:30"
 * - 'dd/mm/yyyy': "01/09/2025, 14:30"
 * @param {string|Date} isoString 
 * @returns {string}
 */
export function formatFechaHora(isoString) {
  if (!isoString) return ''
  const d = new Date(isoString)
  if (isNaN(d.getTime())) return String(isoString)

  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const dateFormatted = formatFecha(`${y}-${m}-${day}`)

  const hours = String(d.getHours()).padStart(2, '0')
  const mins = String(d.getMinutes()).padStart(2, '0')

  return `${dateFormatted}, ${hours}:${mins}`
}

const DIAS_SEMANA_MAP = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  'miércoles': 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  'sábado': 6,
}

/**
 * Devuelve la fecha en formato ISO local (YYYY-MM-DD) sin desfase UTC.
 * @param {Date|string|number} [date]
 * @returns {string}
 */
export function getHoyLocalIso(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  const ry = d.getFullYear()
  const rm = String(d.getMonth() + 1).padStart(2, '0')
  const rd = String(d.getDate()).padStart(2, '0')
  return `${ry}-${rm}-${rd}`
}

/**
 * Suma `days` días a una fecha ISO (YYYY-MM-DD) sin desfase UTC.
 */
export function addDaysIso(isoStr, days) {
  if (!isoStr) return ''
  const [y, m, d] = String(isoStr).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  const dt = new Date(y, m - 1, d + days)
  const ry = dt.getFullYear()
  const rm = String(dt.getMonth() + 1).padStart(2, '0')
  const rd = String(dt.getDate()).padStart(2, '0')
  return `${ry}-${rm}-${rd}`
}

/**
 * Infiere automáticamente qué reunión es afectada ('entre_semana' | 'fin_semana' | 'ambas')
 * según el día (o los 3 días en caso de Asamblea Regional) por el que pasa el evento.
 */
export function inferirAfectaReunion(
  tipoEvento,
  fechaIso,
  diaReunionEntreSemana = 'Martes',
  diaReunionFinSemana = 'Sábado'
) {
  const numEntre = DIAS_SEMANA_MAP[(diaReunionEntreSemana || 'Martes').toLowerCase().trim()] ?? 2
  const numFin = DIAS_SEMANA_MAP[(diaReunionFinSemana || 'Sábado').toLowerCase().trim()] ?? 6

  if (!fechaIso) {
    return tipoEvento === 'asamblea_circuito' || tipoEvento === 'asamblea_regional'
      ? 'fin_semana'
      : 'entre_semana'
  }

  // Conmemoración: si cae entre lunes y viernes (1..5), cancela la reunión de entre semana;
  // si cae sábado o domingo (0, 6), afecta solo la reunión de fin de semana.
  if (tipoEvento === 'conmemoracion') {
    const [cy, cm, cd] = String(fechaIso).slice(0, 10).split('-').map(Number)
    if (cy && cm && cd) {
      const dow = new Date(cy, cm - 1, cd).getDay()
      return dow === 0 || dow === 6 ? 'fin_semana' : 'entre_semana'
    }
    return 'entre_semana'
  }

  const diasIso =
    tipoEvento === 'asamblea_regional'
      ? [fechaIso, addDaysIso(fechaIso, 1), addDaysIso(fechaIso, 2)]
      : [fechaIso]

  let tocaEntre = false
  let tocaFin = false

  for (const iso of diasIso) {
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
    if (!y || !m || !d) continue
    const dayOfWeek = new Date(y, m - 1, d).getDay()
    if (dayOfWeek === numEntre) tocaEntre = true
    if (dayOfWeek === numFin) tocaFin = true
  }

  if (tocaEntre && tocaFin) return 'ambas'
  if (tocaFin) return 'fin_semana'
  if (tocaEntre) return 'entre_semana'

  if (tipoEvento === 'asamblea_circuito' || tipoEvento === 'asamblea_regional') {
    return 'fin_semana'
  }
  return 'entre_semana'
}

/**
 * Determina el impacto completo de los eventos y excepciones de reunión sobre una semana del programa S-140.
 *
 * @param {Object} semana Objeto de programa_semanas ({ id, fecha_inicio, fecha_fin, ... })
 * @param {Array} [eventos=[]] Lista de eventos_reunion
 * @param {string} [diaReunionEntreSemana='Martes']
 * @param {string} [diaReunionFinSemana='Sábado']
 * @returns {Object}
 */
export function getImpactoEventoSemana(
  semana,
  eventos = [],
  diaReunionEntreSemana = 'Martes',
  diaReunionFinSemana = 'Sábado'
) {
  const vacio = {
    evento: null,
    cancelaEntreSemana: false,
    esAsamblea: false,
    esAsambleaCircuito: false,
    esAsambleaRegional: false,
    esConmemoracion: false,
    esCancelada: false,
    esVisita: false,
    esVisitaSC: false,
    esVisitaSucursal: false,
    esDesplazada: false,
    fechaEfectiva: null,
    horaEfectiva: null,
    tituloEvento: null,
    descripcion: '',
    motivo: '',
    nombreVisitante: null,
    oracionVisitante: true,
    subtipoEvento: null,
    datosPrograma: null,
    lugar: '',
  }

  if (!semana || !Array.isArray(eventos) || eventos.length === 0) {
    return vacio
  }

  const fInicio = String(semana.fecha_inicio || '').slice(0, 10)
  const fFin = String(semana.fecha_fin || '').slice(0, 10)

  // Encontrar el evento que coincide con esta semana
  const ev = eventos.find(e => {
    if (!e) return false
    if (e.semana_id && e.semana_id === semana.id) return true

    // Caso Asamblea Regional: dura 3 días seguidos
    if (e.tipo_evento === 'asamblea_regional') {
      const start = String(e.fecha_efectiva || e.fecha_original || '').slice(0, 10)
      if (start && fInicio && fFin) {
        const d1 = start
        const d2 = addDaysIso(start, 1)
        const d3 = addDaysIso(start, 2)
        if (
          (d1 >= fInicio && d1 <= fFin) ||
          (d2 >= fInicio && d2 <= fFin) ||
          (d3 >= fInicio && d3 <= fFin)
        ) {
          return true
        }
      }
    }

    const fOrig = String(e.fecha_original || '').slice(0, 10)
    const fEfect = String(e.fecha_efectiva || '').slice(0, 10)

    if (fOrig && fInicio && fFin && fOrig >= fInicio && fOrig <= fFin) return true
    if (fEfect && fInicio && fFin && fEfect >= fInicio && fEfect <= fFin) return true

    return false
  })

  if (!ev) return vacio

  const tipo = ev.tipo_evento || ''
  const afecta = ev.afecta_reunion || inferirAfectaReunion(tipo, ev.fecha_original || ev.fecha_efectiva, diaReunionEntreSemana, diaReunionFinSemana)
  const afectaEntreSemana = afecta === 'entre_semana' || afecta === 'ambas'

  // Reglas de negocio confirmadas por el usuario:
  // 1. Asamblea Regional y Asamblea de Circuito siempre cancelan la reunión de entre semana de esa misma semana
  // 2. Conmemoración cancela la reunión de entre semana si cae entre lunes y viernes (afectaEntreSemana)
  // 3. Reunión cancelada cancela si afecta entre semana
  const esAR = tipo === 'asamblea_regional'
  const esAC = tipo === 'asamblea_circuito'
  const esConm = tipo === 'conmemoracion'
  const esCanc = tipo === 'reunion_cancelada'
  const esDesp = tipo === 'reunion_desplazada'
  const esSC = tipo === 'visita_sc'
  const esSuc = tipo === 'visita_sucursal'
  const esVisita = esSC || esSuc

  const cancelaEntreSemana = esAR || esAC || (esConm && afectaEntreSemana) || (esCanc && afectaEntreSemana)
  const esAsamblea = esAR || esAC

  const tituloEvento = ev.titulo_evento || (
    esAR ? 'Asamblea Regional' :
    esAC ? 'Asamblea de Circuito' :
    esConm ? 'Conmemoración de la muerte de Cristo' :
    esCanc ? 'Reunión Cancelada' :
    esDesp ? 'Reunión Desplazada' :
    esSC ? 'Visita del Superintendente de Circuito' :
    esSuc ? 'Visita de Representante de Sucursal' :
    'Evento Especial'
  )

  const nombreVisitante = esVisita
    ? (ev.nombre_visitante || (esSC ? 'Superintendente de Circuito' : 'Representante de la Sucursal'))
    : null

  const oracionVisitante = ev.oracion_visitante !== false

  return {
    evento: ev,
    cancelaEntreSemana,
    esAsamblea,
    esAsambleaCircuito: esAC,
    esAsambleaRegional: esAR,
    esConmemoracion: esConm,
    esCancelada: esCanc && cancelaEntreSemana,
    esVisita,
    esVisitaSC: esSC,
    esVisitaSucursal: esSuc,
    esDesplazada: esDesp,
    fechaEfectiva: ev.fecha_efectiva || null,
    horaEfectiva: ev.hora_efectiva || null,
    tituloEvento,
    descripcion: ev.descripcion ? ev.descripcion.replace(/\[VISITANTE:[^\]]+\]/, '').trim() : '',
    motivo: tituloEvento,
    nombreVisitante,
    oracionVisitante,
    subtipoEvento: ev.subtipo_evento || ev.datos_programa?.subtipo || null,
    datosPrograma: ev.datos_programa || null,
    lugar: String(ev.lugar || '').trim(),
  }
}

/**
 * Calcula la reunión más próxima (rotando dinámicamente entre reunión de entre semana
 * y reunión de fin de semana) según los días y horas configurados, considerando
 * también excepciones y eventos especiales (asambleas, reuniones desplazadas o canceladas).
 *
 * @param {Object} [config]
 * @param {Date} [fechaReferencia] Fecha base para cálculo (permite pruebas deterministas)
 * @param {Array} [eventos=[]] Lista de eventos o excepciones de reunión
 * @returns {Object}
 */
export function getProximaReunion(config = {}, fechaReferencia = new Date(), eventos = []) {
  const hoy = new Date(fechaReferencia)

  const diaEntre = (config?.diaReunionEntreSemana || 'Martes').toLowerCase().trim()
  const horaEntre = config?.horaReunionEntreSemana || '19:30'
  const diaFin = (config?.diaReunionFinSemana || 'Sábado').toLowerCase().trim()
  const horaFin = config?.horaReunionFinSemana || '18:00'

  const targetDayEntre = DIAS_SEMANA_MAP[diaEntre] ?? 2 // Martes por defecto
  const targetDayFin = DIAS_SEMANA_MAP[diaFin] ?? 6   // Sábado por defecto

  function parseHora(str) {
    const parts = (str || '19:00').split(':').map(Number)
    return { h: parts[0] || 0, m: parts[1] || 0 }
  }

  function toIsoDate(d) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const dia = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${dia}`
  }

  function calcularOcurrencia(targetDay, horaStr) {
    const { h, m } = parseHora(horaStr)
    const currentDay = hoy.getDay()

    let diasHasta = (targetDay - currentDay + 7) % 7
    if (diasHasta === 0) {
      // Es hoy mismo: verificar si la hora ya pasó
      const horaReunionHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), h, m, 0)
      if (hoy.getTime() >= horaReunionHoy.getTime()) {
        diasHasta = 7
      }
    }

    const fechaTarget = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + diasHasta, h, m, 0)
    return {
      fecha: fechaTarget,
      diasRestantes: diasHasta,
      diffMs: fechaTarget.getTime() - hoy.getTime(),
      horaStr,
    }
  }

  let candEntre = calcularOcurrencia(targetDayEntre, horaEntre)
  let candFin = calcularOcurrencia(targetDayFin, horaFin)

  // Evaluar eventos especiales que afecten o desplacen las reuniones
  const listaEventos = Array.isArray(eventos) ? eventos : []

  function aplicarEvento(cand, tipoReunion) {
    const candIso = toIsoDate(cand.fecha)
    const evt = listaEventos.find(e => {
      if (e.tipo_evento === 'asamblea_regional') {
        const baseIso = e.fecha_efectiva || e.fecha_original
        if (baseIso) {
          const diasAsamblea = [baseIso, addDaysIso(baseIso, 1), addDaysIso(baseIso, 2)]
          if (diasAsamblea.includes(candIso)) return true
        }
      }
      if (e.fecha_original === candIso || e.fecha_efectiva === candIso) {
        return true
      }
      return false
    })

    if (!evt) return { cand, evento: null }

    if (evt.tipo_evento === 'reunion_desplazada' && evt.fecha_efectiva) {
      const [ey, em, ed] = evt.fecha_efectiva.split('-').map(Number)
      const horaEfStr = evt.hora_efectiva || cand.horaStr
      const { h, m } = parseHora(horaEfStr)
      const fechaDesplazada = new Date(ey, em - 1, ed, h, m, 0)

      if (fechaDesplazada.getTime() >= hoy.getTime()) {
        const msPerDay = 1000 * 60 * 60 * 24
        const midHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()
        const midTarget = new Date(ey, em - 1, ed).getTime()
        const diasRestantes = Math.max(0, Math.round((midTarget - midHoy) / msPerDay))

        return {
          cand: {
            fecha: fechaDesplazada,
            diasRestantes,
            diffMs: fechaDesplazada.getTime() - hoy.getTime(),
            horaStr: horaEfStr,
          },
          evento: evt,
        }
      }
    }

    return { cand, evento: evt }
  }

  const resEntre = aplicarEvento(candEntre, 'entre_semana')
  const resFin = aplicarEvento(candFin, 'fin_semana')

  candEntre = resEntre.cand
  candFin = resFin.cand

  const esEntreSemana = candEntre.diffMs <= candFin.diffMs
  const ganador = esEntreSemana ? candEntre : candFin
  const eventoActivo = esEntreSemana ? resEntre.evento : resFin.evento

  const DIAS_NOMBRES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const nombreDia = DIAS_NOMBRES[ganador.fecha.getDay()] || (esEntreSemana ? (config?.diaReunionEntreSemana || 'Martes') : (config?.diaReunionFinSemana || 'Sábado'))

  let nombreReunion = esEntreSemana ? 'Vida y Ministerio' : 'Reunión Pública'

  const diaNum = ganador.fecha.getDate()
  const mesNom = MESES[ganador.fecha.getMonth()]

  let badgeTexto = ''
  let badgeVariant = 'neutral'
  if (ganador.diasRestantes === 0) {
    badgeTexto = 'Hoy'
    badgeVariant = 'success'
  } else if (ganador.diasRestantes === 1) {
    badgeTexto = 'Mañana'
    badgeVariant = 'warning'
  } else {
    badgeTexto = `En ${ganador.diasRestantes} días`
    badgeVariant = 'neutral'
  }

  // Modificadores de evento especial
  let esDesplazada = false
  let esCancelada = false
  let esAsamblea = false
  let esVisitaSC = false

  if (eventoActivo) {
    if (eventoActivo.tipo_evento === 'reunion_desplazada') {
      esDesplazada = true
      badgeVariant = 'warning'
      badgeTexto = ganador.diasRestantes === 0
        ? 'Hoy (Desplazada)'
        : (ganador.diasRestantes === 1 ? 'Mañana (Desplazada)' : 'Desplazada')
    } else if (eventoActivo.tipo_evento === 'reunion_cancelada') {
      esCancelada = true
      nombreReunion = `${nombreReunion} (Cancelada)`
      badgeVariant = 'danger'
      badgeTexto = 'Cancelada'
    } else if (eventoActivo.tipo_evento === 'asamblea_circuito' || eventoActivo.tipo_evento === 'asamblea_regional') {
      esAsamblea = true
      nombreReunion = eventoActivo.titulo_evento || (eventoActivo.tipo_evento === 'asamblea_circuito' ? 'Asamblea de Circuito' : 'Asamblea Regional')
      badgeVariant = 'purple'
      badgeTexto = 'Asamblea'
    } else if (eventoActivo.tipo_evento === 'conmemoracion') {
      nombreReunion = eventoActivo.titulo_evento || 'Conmemoración de la muerte de Cristo'
      badgeVariant = 'danger'
      badgeTexto = 'Conmemoración'
    } else if (eventoActivo.tipo_evento === 'visita_sc' || eventoActivo.tipo_evento === 'visita_sucursal') {
      esVisitaSC = true
      nombreReunion = `${nombreReunion} (${eventoActivo.tipo_evento === 'visita_sc' ? 'Visita SC' : 'Visita Sucursal'})`
    }
  }

  return {
    tipo: esEntreSemana ? 'entre_semana' : 'fin_semana',
    fechaIso: getHoyLocalIso(ganador.fecha),
    nombreReunion,
    nombreDia,
    hora: ganador.horaStr,
    horaFormateada: `${ganador.horaStr} hrs`,
    textoFormateado: `${nombreDia} ${diaNum} de ${mesNom}`,
    diasRestantes: ganador.diasRestantes,
    badgeTexto,
    badgeVariant,
    eventoEspecial: eventoActivo,
    esDesplazada,
    esCancelada,
    esAsamblea,
    esVisitaSC,
  }
}


