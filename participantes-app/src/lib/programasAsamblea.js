// src/lib/programasAsamblea.js — Utilidades y cliente para programas oficiales de Asamblea (JW.org)
import { formatFechaLegible, addDaysIso } from './fechas.js'

export const BUCKET_PROGRAMAS_ASAMBLEA = 'programas-asamblea'

export const SUBTIPOS_ASAMBLEA_CIRCUITO = [
  {
    id: 'con_sc',
    label: 'Con el Superintendente de Circuito',
    shortLabel: 'Con Superintendente de Circuito',
    badgeLabel: 'Con SC',
    pubPrefix: 'ca-copgm',
    descripcion: 'Asamblea de circuito con la visita del superintendente de circuito',
  },
  {
    id: 'con_sucursal',
    label: 'Con Representante de la Sucursal',
    shortLabel: 'Con Representante de Sucursal',
    badgeLabel: 'Con Sucursal',
    pubPrefix: 'ca-brpgm',
    descripcion: 'Asamblea de circuito con la visita de un representante de la sucursal',
  },
]

const asambleaImageCache = new Map()

export function limpiarCacheImagenAsamblea() {
  asambleaImageCache.clear()
}

export function getMetaSubtipoAsamblea(subtipo) {
  return SUBTIPOS_ASAMBLEA_CIRCUITO.find(s => s.id === subtipo) || null
}

/**
 * Calcula el año de servicio JW (septiembre a agosto) para una fecha ISO YYYY-MM-DD.
 * Ejemplos:
 * - '2026-08-29' → 2025-2026 (sufijo '26')
 * - '2026-09-05' → 2026-2027 (sufijo '27')
 * - '2026-12-11' → 2026-2027 (sufijo '27')
 */
export function calcularAnioServicio(fechaIso) {
  let y
  let m
  const match = String(fechaIso || '').trim().match(/^(\d{4})-(\d{2})/)
  if (match) {
    y = parseInt(match[1], 10)
    m = parseInt(match[2], 10)
  } else {
    const now = new Date()
    y = now.getFullYear()
    m = now.getMonth() + 1
  }

  const anioInicio = m >= 9 ? y : y - 1
  const anioFin = anioInicio + 1
  return {
    anioInicio,
    anioFin,
    anioServicio: `${anioInicio}-${anioFin}`,
    sufijo: String(anioFin).slice(-2),
  }
}

/**
 * Calcula el año calendario para la Asamblea Regional (ej. '2026-07-17' → '2026', sufijo '26').
 */
export function calcularAnioCalendario(fechaIso) {
  const match = String(fechaIso || '').trim().match(/^(\d{4})/)
  const anio = match ? parseInt(match[1], 10) : new Date().getFullYear()
  return {
    anio,
    anioTexto: String(anio),
    sufijo: String(anio).slice(-2),
  }
}

/**
 * Calcula la etiqueta de periodo según tipo de asamblea:
 * - Asamblea de Circuito: año de servicio ('2026-2027')
 * - Asamblea Regional: año calendario ('2026')
 */
export function calcularPeriodoAsamblea(tipoEvento, fechaIso) {
  if (tipoEvento === 'asamblea_regional') {
    const { anioTexto, sufijo } = calcularAnioCalendario(fechaIso)
    return { periodo: anioTexto, sufijo }
  }
  const { anioServicio, sufijo } = calcularAnioServicio(fechaIso)
  return { periodo: anioServicio, sufijo }
}

/**
 * Construye el código oficial de publicación JW.org según tipo, subtipo y fecha.
 * - AC: usa año de servicio ('2026-11-14' → 'ca-copgm27' / 'ca-brpgm27')
 * - AR: usa año calendario ('2026-07-17' → 'co-pgm26')
 */
export function construirPubCodeAsamblea(tipoEvento, subtipo, fechaIso) {
  if (tipoEvento === 'asamblea_circuito') {
    const { sufijo } = calcularAnioServicio(fechaIso)
    if (subtipo === 'con_sucursal') return `ca-brpgm${sufijo}`
    if (subtipo === 'con_sc') return `ca-copgm${sufijo}`
    return null
  }
  if (tipoEvento === 'asamblea_regional') {
    const { sufijo } = calcularAnioCalendario(fechaIso)
    return `co-pgm${sufijo}`
  }
  return null
}

/**
 * Formatea una hora en formato 24h ("09:40" o "09:40:00") a 12h español ("9:40 a. m.").
 */
export function formatearHoraAsamblea12(horaStr) {
  if (!horaStr) return ''
  const match = String(horaStr).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return String(horaStr).trim()
  let h = parseInt(match[1], 10)
  const min = match[2]
  if (Number.isNaN(h)) return ''
  const periodo = h >= 12 ? 'p. m.' : 'a. m.'
  if (h === 0) h = 12
  else if (h > 12) h -= 12
  return `${h}:${min} ${periodo}`
}

/**
 * Genera indicaciones claras y concisas para encontrar el programa en JW Library y JW.org.
 */
export function construirIndicacionesBusqueda(programa = {}) {
  const existente = programa?.indicaciones_busqueda
  if (existente && typeof existente === 'object' && existente.jwLibrary && existente.jwOrg) {
    return {
      jwLibrary: String(existente.jwLibrary),
      jwOrg: String(existente.jwOrg),
      urlCorta: String(existente.urlCorta || 'jw.org/es/biblioteca/programas'),
    }
  }

  const tipoAsamblea = programa?.tipo_asamblea || programa?.tipo_evento || 'asamblea_circuito'
  const anio = programa?.anio_servicio || ''
  if (tipoAsamblea === 'asamblea_regional') {
    const tituloRegional =
      programa?.titulo_publicacion ||
      `Programa de la asamblea regional${anio ? ` ${anio}` : ''}`
    return {
      jwLibrary: `Biblioteca → Programas → “${tituloRegional}”`,
      jwOrg: 'jw.org → Biblioteca → Programas',
      urlCorta: 'jw.org/es/biblioteca/programas',
    }
  }

  const subtipo = programa?.subtipo || programa?.subtipo_evento || null
  const modalidadTexto =
    subtipo === 'con_sucursal'
      ? 'con representante de la sucursal'
      : subtipo === 'con_sc'
      ? 'con el superintendente de circuito'
      : ''

  const tituloBuscable =
    programa?.titulo_publicacion ||
    `Programa de la asamblea de circuito${anio ? ` ${anio}` : ''}${modalidadTexto ? ` (${modalidadTexto})` : ''}`

  return {
    jwLibrary: `Biblioteca → Programas → “${tituloBuscable}”`,
    jwOrg: 'jw.org → Biblioteca → Programas',
    urlCorta: 'jw.org/es/biblioteca/programas',
  }
}

/**
 * Resuelve la URL pública de la ilustración desde Supabase Storage (con fallback a imagen_url original).
 */
export function obtenerUrlPublicaImagenAsamblea(storagePath, supabaseClient, fallbackUrl = '') {
  if (storagePath && supabaseClient?.storage) {
    try {
      const { data } = supabaseClient.storage
        .from(BUCKET_PROGRAMAS_ASAMBLEA)
        .getPublicUrl(storagePath)
      if (data?.publicUrl) return data.publicUrl
    } catch {
      // Fallback a URL externa
    }
  }
  return fallbackUrl || ''
}

/**
 * Prepara el snapshot compacto para almacenar en eventos_reunion.datos_programa.
 */
export function normalizarSnapshotPrograma(programa) {
  if (!programa || typeof programa !== 'object') return null
  return {
    pub_code: programa.pub_code || null,
    tipo_asamblea: programa.tipo_asamblea || 'asamblea_circuito',
    subtipo: programa.subtipo || null,
    anio_servicio: programa.anio_servicio || null,
    titulo_publicacion: programa.titulo_publicacion || '',
    tema: programa.tema || '',
    texto_biblico: programa.texto_biblico || '',
    hora_inicio: programa.hora_inicio || '09:40',
    hora_fin: programa.hora_fin || null,
    imagen_url: programa.imagen_url || null,
    imagen_portada_url: programa.imagen_portada_url || null,
    imagen_storage_path: programa.imagen_storage_path || null,
    jw_org_url: programa.jw_org_url || null,
    jw_finder_url: programa.jw_finder_url || null,
    pdf_url: programa.pdf_url || null,
    indicaciones_busqueda: construirIndicacionesBusqueda(programa),
  }
}

/**
 * Combina un registro de eventos_reunion con sus metadatos de programa de asamblea
 * para entregar un objeto listo para Calendario, Programa, S140Vista y generadorS140Xml.
 */
export function resolverDatosAsambleaEvento(evento, supabaseClient = null) {
  if (!evento) return null
  const tipo = evento.tipo_evento || ''
  if (tipo !== 'asamblea_circuito' && tipo !== 'asamblea_regional') return null

  const dp =
    evento.datos_programa && typeof evento.datos_programa === 'object'
      ? evento.datos_programa
      : null

  const esRegional = tipo === 'asamblea_regional'
  const subtipo = esRegional ? null : evento.subtipo_evento || dp?.subtipo || null
  const metaSubtipo = getMetaSubtipoAsamblea(subtipo)
  const fechaIso = String(evento.fecha_efectiva || evento.fecha_original || '').slice(0, 10)
  const fechaFinIso = esRegional && fechaIso ? addDaysIso(fechaIso, 2) : ''
  const fechaLegible = fechaIso ? formatFechaLegible(fechaIso, true) : ''
  const fechaFinLegible = fechaFinIso ? formatFechaLegible(fechaFinIso, true) : ''
  const rangoFechasLegible =
    esRegional && fechaLegible && fechaFinLegible
      ? `${fechaLegible} – ${fechaFinLegible}`
      : fechaLegible
  const horaRaw = evento.hora_efectiva || dp?.hora_inicio || ''
  const horaFormateada = formatearHoraAsamblea12(horaRaw)
  const anioServicio =
    dp?.anio_servicio || (fechaIso ? calcularPeriodoAsamblea(tipo, fechaIso).periodo : '')

  const imagenPublicaUrl = obtenerUrlPublicaImagenAsamblea(
    dp?.imagen_storage_path,
    supabaseClient,
    dp?.imagen_url || ''
  )

  const descripcionLimpia = evento.descripcion
    ? String(evento.descripcion).replace(/\[VISITANTE:[^\]]+\]/, '').trim()
    : ''
  const lugar = String(evento.lugar || dp?.lugar || '').trim()

  const tienePrograma = Boolean(dp && (dp.tema || dp.titulo_publicacion || dp.pub_code))

  const indicaciones = tienePrograma
    ? construirIndicacionesBusqueda({
        ...dp,
        tipo_asamblea: tipo,
        subtipo,
        anio_servicio: anioServicio,
      })
    : (tipo === 'asamblea_circuito' && subtipo) || esRegional
    ? construirIndicacionesBusqueda({
        tipo_asamblea: tipo,
        subtipo,
        anio_servicio: anioServicio,
      })
    : null

  return {
    tipo_evento: tipo,
    esCircuito: tipo === 'asamblea_circuito',
    esRegional,
    subtipo,
    subtipo_label: metaSubtipo?.label || '',
    subtipo_short: metaSubtipo?.shortLabel || '',
    subtipo_badge: metaSubtipo?.badgeLabel || '',
    anio_servicio: anioServicio,
    pub_code:
      dp?.pub_code ||
      ((esRegional || subtipo) && fechaIso ? construirPubCodeAsamblea(tipo, subtipo, fechaIso) : null),
    titulo_evento: evento.titulo_evento || (esRegional ? 'Asamblea Regional' : 'Asamblea de Circuito'),
    titulo_publicacion: dp?.titulo_publicacion || '',
    tema: dp?.tema || '',
    texto_biblico: dp?.texto_biblico || '',
    fecha_iso: fechaIso,
    fecha_fin_iso: fechaFinIso,
    fecha_legible: rangoFechasLegible,
    fecha_inicio_legible: fechaLegible,
    fecha_fin_legible: fechaFinLegible,
    hora_inicio: horaRaw ? String(horaRaw).slice(0, 5) : '',
    hora_inicio_12: horaFormateada,
    hora_fin: dp?.hora_fin || '',
    lugar,
    descripcion: descripcionLimpia,
    imagen_url: imagenPublicaUrl || '',
    imagen_original_url: dp?.imagen_url || '',
    imagen_storage_path: dp?.imagen_storage_path || null,
    jw_org_url: dp?.jw_org_url || null,
    jw_finder_url: dp?.jw_finder_url || null,
    pdf_url: dp?.pdf_url || null,
    indicaciones_busqueda: indicaciones,
    tienePrograma,
  }
}

/**
 * Normaliza los datos de un evento de Conmemoración para Programa, S140Vista y generadorS140Xml.
 */
export function resolverDatosConmemoracionEvento(evento) {
  if (!evento || evento.tipo_evento !== 'conmemoracion') return null
  const fechaIso = String(evento.fecha_efectiva || evento.fecha_original || '').slice(0, 10)
  const horaRaw = evento.hora_efectiva || ''
  const descripcionLimpia = evento.descripcion
    ? String(evento.descripcion).replace(/\[VISITANTE:[^\]]+\]/, '').trim()
    : ''
  return {
    tipo_evento: 'conmemoracion',
    titulo_evento: evento.titulo_evento || 'Conmemoración de la muerte de Cristo',
    fecha_iso: fechaIso,
    fecha_legible: fechaIso ? formatFechaLegible(fechaIso, true) : '',
    hora_inicio: horaRaw ? String(horaRaw).slice(0, 5) : '',
    hora_inicio_12: formatearHoraAsamblea12(horaRaw),
    lugar: String(evento.lugar || '').trim(),
    descripcion: descripcionLimpia,
  }
}

/**
 * Consulta primero la tabla programas_asamblea y, si no existe (o force=true),
 * invoca la Edge Function fetch-programa-asamblea para descargar desde JW.org.
 */
export async function cargarProgramaAsamblea({
  tipo = 'asamblea_circuito',
  subtipo,
  fecha,
  force = false,
  supabaseClient,
}) {
  if (!supabaseClient) {
    return { status: 'error', error: 'Cliente Supabase no disponible' }
  }
  const pubCode = construirPubCodeAsamblea(tipo, tipo === 'asamblea_regional' ? null : subtipo, fecha)
  if (!pubCode) {
    return {
      status: 'invalid_params',
      error:
        tipo === 'asamblea_circuito'
          ? 'Selecciona la modalidad de la asamblea'
          : 'No se pudo determinar el código del programa',
    }
  }

  // 1. Intentar lectura rápida desde caché en tabla programas_asamblea
  if (!force) {
    try {
      const { data: cached, error } = await supabaseClient
        .from('programas_asamblea')
        .select('*')
        .eq('pub_code', pubCode)
        .maybeSingle()

      if (!error && cached) {
        return { status: 'cached', programa: cached }
      }
    } catch {
      // Continuar con la Edge Function
    }
  }

  // 2. Invocar Edge Function fetch-programa-asamblea
  try {
    const { data, error } = await supabaseClient.functions.invoke('fetch-programa-asamblea', {
      body: { tipo, subtipo, fecha, force },
    })

    if (error) {
      return {
        status: 'error',
        error: error.message || 'No se pudo consultar el programa en JW.org',
      }
    }

    if (data?.programa) {
      return { status: data.status || 'fetched', programa: data.programa }
    }

    if (data?.status === 'not_published') {
      return {
        status: 'not_published',
        message: data.message || `El programa aún no está publicado en JW.org (${pubCode}).`,
      }
    }

    return {
      status: 'error',
      error: data?.error || 'Respuesta inesperada al cargar programa de asamblea',
    }
  } catch (err) {
    return {
      status: 'error',
      error: err?.message || 'Error de conexión al buscar programa en JW.org',
    }
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader()
      reader.onloadend = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(new Error('No se pudo leer el blob de imagen'))
      reader.readAsDataURL(blob)
      return
    }
    blob
      .arrayBuffer()
      .then(buf => {
        const mime = blob.type || 'image/jpeg'
        const b64 = globalThis.Buffer ? globalThis.Buffer.from(buf).toString('base64') : ''
        resolve(b64 ? `data:${mime};base64,${b64}` : '')
      })
      .catch(reject)
  })
}

function medirDimensionesImagen(dataUrl) {
  return new Promise(resolve => {
    if (typeof Image === 'undefined' || !dataUrl) {
      resolve({ width: 1200, height: 600 })
      return
    }
    const img = new Image()
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 1200,
        height: img.naturalHeight || 600,
      })
    }
    img.onerror = () => resolve({ width: 1200, height: 600 })
    img.src = dataUrl
  })
}

/**
 * Descarga la ilustración de asamblea desde Supabase Storage (evitando CORS)
 * y la convierte a { dataUrl, base64, mimeType, width, height, filename } para HTML/PDF y Word (.docx).
 */
export async function descargarImagenAsambleaComoDataUrl(asamblea, supabaseClient = null) {
  if (!asamblea) return null
  const storagePath = asamblea.imagen_storage_path
  const cacheKey = storagePath || asamblea.imagen_url || asamblea.pub_code
  if (!cacheKey) return null

  if (asambleaImageCache.has(cacheKey)) {
    return asambleaImageCache.get(cacheKey)
  }

  let blob = null
  let filename = storagePath || `${asamblea.pub_code || 'asamblea'}_banner.jpg`

  // 1. Preferir descarga desde Supabase Storage (sin CORS)
  if (storagePath && supabaseClient?.storage) {
    try {
      const { data, error } = await supabaseClient.storage
        .from(BUCKET_PROGRAMAS_ASAMBLEA)
        .download(storagePath)
      if (!error && data) {
        blob = data
      }
    } catch {
      // Intentar fallback con fetch si existe URL pública
    }
  }

  // 2. Fallback: fetch a URL pública (Storage publicUrl o externa si permite CORS)
  if (!blob && asamblea.imagen_url && typeof fetch === 'function') {
    try {
      const res = await fetch(asamblea.imagen_url)
      if (res.ok) {
        blob = await res.blob()
      }
    } catch {
      return null
    }
  }

  if (!blob) return null

  try {
    const dataUrl = await blobToDataUrl(blob)
    if (!dataUrl) return null
    const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '')
    const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/)
    const mimeType = mimeMatch?.[1] || blob.type || 'image/jpeg'
    const { width, height } = await medirDimensionesImagen(dataUrl)

    const resultado = {
      dataUrl,
      base64,
      mimeType,
      width,
      height,
      filename,
      alt: asamblea.tema || asamblea.titulo_publicacion || 'Ilustración de asamblea',
    }
    asambleaImageCache.set(cacheKey, resultado)
    return resultado
  } catch {
    return null
  }
}
