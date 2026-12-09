// ============================================================
// epubParser.js — Parser del EPUB mwb para extraer semanas
// Usa PizZip para descomprimir y DOMParser para leer el HTML
// ============================================================

import { calcularHorariosSMT, calcularHorariosVC } from './horarios'

const MIME_POR_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
}

/**
 * Convierte un Uint8Array a Base64 de forma segura en navegador y Node/Vitest.
 */
export function uint8ArrayToBase64(bytes) {
  if (!bytes || bytes.length === 0) return ''
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode.apply(null, slice)
  }
  if (typeof btoa === 'function') {
    return btoa(binary)
  }
  return globalThis.Buffer ? globalThis.Buffer.from(bytes).toString('base64') : ''
}

/**
 * Lee las dimensiones reales (px) de imágenes PNG o JPEG directamente desde sus bytes.
 */
export function leerDimensionesImagen(bytes, mimeType = '') {
  const fallback = { width: 800, height: 450 }
  if (!bytes || bytes.length < 24) return fallback

  // PNG: firma 89 50 4E 47, IHDR en bytes 16..23
  if (
    mimeType === 'image/png' ||
    (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
  ) {
    const width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]
    const height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]
    if (width > 0 && height > 0) return { width, height }
  }

  // JPEG: firma FF D8, buscar marcador SOF0..SOF2
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 8 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++
        continue
      }
      const marker = bytes[i + 1]
      if (marker === 0xff) {
        i++
        continue
      }
      // Marcadores sin longitud
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        i += 2
        continue
      }
      // SOF0..SOF15 (excepto DHT=0xC4, JPG=0xC8, DAC=0xCC)
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        const height = (bytes[i + 5] << 8) | bytes[i + 6]
        const width = (bytes[i + 7] << 8) | bytes[i + 8]
        if (width > 0 && height > 0) return { width, height }
        break
      }
      const segLen = (bytes[i + 2] << 8) | bytes[i + 3]
      if (segLen < 2) break
      i += 2 + segLen
    }
  }

  return fallback
}

/**
 * Resuelve una ruta relativa dentro de un archivo ZIP a partir del archivo XHTML base.
 */
export function resolverRutaRelativaZip(baseFilePath = '', relHref = '') {
  if (!relHref) return ''
  const cleanRel = decodeURIComponent(String(relHref).split('#')[0].split('?')[0].trim())
  if (!cleanRel) return ''
  if (cleanRel.startsWith('/')) return cleanRel.slice(1)

  const baseDir = baseFilePath.includes('/')
    ? baseFilePath.substring(0, baseFilePath.lastIndexOf('/'))
    : ''
  const stack = baseDir ? baseDir.split('/').filter(Boolean) : []

  for (const part of cleanRel.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (stack.length > 0) stack.pop()
    } else {
      stack.push(part)
    }
  }
  return stack.join('/')
}

function limpiarTextoBloqueParte(raw) {
  if (!raw) return ''
  let t = String(raw)
    .replace(/[\u00A0\u200B\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  t = t.replace(/^\(\d+\s*mins?\.?\)\s*/i, '').trim()
  return t
}

/**
 * Extrae los párrafos/viñetas descriptivos asociados a un encabezado de parte dentro del XHTML.
 */
export function extraerDetalleParte(heading) {
  if (!heading) return []
  const bloques = []
  let el = heading.nextElementSibling

  while (el) {
    const tag = (el.tagName || '').toUpperCase()
    if (/^H[1-6]$/.test(tag) || tag === 'HR') break
    if (el.querySelector && el.querySelector('h1, h2, h3, h4, h5, h6')) break

    if (tag === 'FIGURE' || tag === 'FIGCAPTION' || tag === 'IMG') {
      el = el.nextElementSibling
      continue
    }

    const nodos = el.querySelectorAll ? Array.from(el.querySelectorAll('p, li')) : []
    if (nodos.length > 0) {
      for (const nodo of nodos) {
        if (nodo.closest && nodo.closest('figure, figcaption')) continue
        if (nodo.tagName?.toUpperCase() === 'LI' && nodo.querySelector('p')) continue
        const txt = limpiarTextoBloqueParte(nodo.textContent)
        if (txt) {
          const prefijo = nodo.tagName?.toUpperCase() === 'LI' ? '• ' : ''
          bloques.push(`${prefijo}${txt}`)
        }
      }
    } else {
      const txt = limpiarTextoBloqueParte(el.textContent)
      if (txt) bloques.push(txt)
    }

    el = el.nextElementSibling
  }

  return bloques
}

function truncarTexto(texto, maxLen = 170) {
  if (!texto || texto.length <= maxLen) return texto
  const corte = texto.slice(0, maxLen)
  const ultimoEspacio = corte.lastIndexOf(' ')
  return `${(ultimoEspacio > 40 ? corte.slice(0, ultimoEspacio) : corte).trim()}…`
}

/**
 * Construye `referencia` (Densidad Media) y `descripcion` (Densidad Densa) a partir de los bloques.
 */
export function construirReferenciaYDescripcion(bloques = [], tipo = '') {
  const limpios = (Array.isArray(bloques) ? bloques : []).filter(Boolean)
  if (limpios.length === 0) {
    return { descripcion: '', referencia: '' }
  }

  const descripcion = limpios.join('\n')
  const primero = limpios[0].replace(/^•\s*/, '').trim()

  // Buscar citas bibliográficas o referencias entre paréntesis en bloques posteriores si el primero no las incluye
  const citasExtra = []
  if (limpios.length > 1) {
    const resto = limpios.slice(1).join(' ')
    const matches = resto.match(/\([^()]{3,65}\)/g) || []
    for (const m of matches) {
      if (!primero.includes(m) && !citasExtra.includes(m)) {
        citasExtra.push(m)
      }
      if (citasExtra.length >= 2) break
    }
  }

  let referencia = primero
  if (tipo && tipo.startsWith('SMT') && limpios.length > 1 && primero.length < 110) {
    const segundo = limpios[1].replace(/^•\s*/, '').trim()
    referencia = `${primero} ${segundo}`
  }

  if (citasExtra.length > 0 && !referencia.includes(citasExtra[0])) {
    const sufijo = ` ${citasExtra.join(' ')}`
    referencia = truncarTexto(referencia, Math.max(90, 175 - sufijo.length)) + sufijo
  } else {
    referencia = truncarTexto(referencia, 180)
  }

  return {
    descripcion,
    referencia: referencia.trim(),
  }
}

/**
 * Extrae la ilustración principal de la semana desde el archivo XHTML y el ZIP del EPUB.
 */
export function extraerImagenSemana(doc, zip, xhtmlPath = '') {
  if (!doc || !zip?.files) return null

  const candidatos = [
    ...Array.from(doc.querySelectorAll('figure img')),
    ...Array.from(doc.querySelectorAll('img')),
  ]

  const vistos = new Set()
  for (const img of candidatos) {
    const src = img.getAttribute('src') || ''
    if (!src || vistos.has(src)) continue
    vistos.add(src)

    if (/(icon|logo|bullet|spacer|pixel)/i.test(src)) continue

    const resolved = resolverRutaRelativaZip(xhtmlPath, src)
    const ext = (resolved.split('.').pop() || '').toLowerCase()
    const mimeType = MIME_POR_EXT[ext]
    if (!mimeType) continue

    let zipEntry = zip.files[resolved] || zip.files[src]
    if (!zipEntry || zipEntry.dir) {
      const basename = resolved.split('/').pop()
      const matchKey = Object.keys(zip.files).find(
        k => !zip.files[k].dir && (k.endsWith(`/${resolved}`) || (basename && k.endsWith(`/${basename}`)))
      )
      if (matchKey) zipEntry = zip.files[matchKey]
    }
    if (!zipEntry || zipEntry.dir) continue

    const bytes = zipEntry.asUint8Array()
    if (!bytes || bytes.length === 0) continue

    const base64 = uint8ArrayToBase64(bytes)
    if (!base64) continue

    const { width, height } = leerDimensionesImagen(bytes, mimeType)
    const figure = img.closest ? img.closest('figure') : null
    const caption = figure?.querySelector('figcaption')?.textContent?.trim() || ''
    const alt = img.getAttribute('alt')?.trim() || ''

    return {
      filename: resolved.split('/').pop() || `imagen.${ext}`,
      mimeType,
      base64,
      dataUrl: `data:${mimeType};base64,${base64}`,
      alt,
      caption,
      width,
      height,
    }
  }

  return null
}

// Horarios fijos de Tesoros (siempre iguales)
const HORARIOS_TB = [
  { inicio: '19:05', fin: '19:15' }, // TB principal 10 min
  { inicio: '19:15', fin: '19:25' }, // Perlas 10 min
  { inicio: '19:25', fin: '19:29' }, // Lectura 4 min
]
  
  // Identificar tipo de asignación SMT por título y descripción
  export function inferirTipoParteSMT(titulo, descripcion = '') {
    const t = String(titulo || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
    const desc = String(descripcion || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/^\(\d+\s*mins?\.?\)\s*/i, '')
      .trim()

    // Si el título mismo dice "discurso" → SMT_DSC (sin ayudante)
    if (t.includes('discurso')) {
      return { tipo: 'SMT_DSC', requiere_ayudante: false }
    }

    // "Expliquemos nuestras creencias" / "Explique sus creencias"
    if (t.includes('expliquemos') || t.includes('explique')) {
      // Si la descripción de esa parte inicia con "Discurso." es un discurso individual
      if (desc.startsWith('discurso')) {
        return { tipo: 'SMT_DSC', requiere_ayudante: false }
      }
      return { tipo: 'SMT_EXP', requiere_ayudante: true }
    }

    // "Empecemos/Empiece conversaciones", "Hagamos/Haga revisitas", "Hagamos/Haga discípulos"
    if (
      t.includes('empecemos') ||
      t.includes('empiece') ||
      t.includes('conversacion') ||
      t.includes('hagamos') ||
      t.includes('haga ') ||
      t.includes('revisita') ||
      t.includes('discipulo')
    ) {
      return { tipo: 'SMT_EST', requiere_ayudante: true }
    }

    return { tipo: 'SMT_DSC', requiere_ayudante: false }
  }

  function inferirTipoSMT() {
    return 'SMT_EST' // tipo provisional, se corrige al hacer push
  }
  
  // Identificar tipo VC por título
  function inferirTipoVC(titulo) {
    const t = titulo.toLowerCase()
    if (t.includes('estudio b') || t.includes('estudio biblico') || t.includes('estudio bíblico')) return 'EBC_CON'
    if (t.includes('necesidades')) return 'NC'
    return 'VC'
  }
  
  // Parser principal de un archivo xhtml de semana
  function parsearSemana(xhtmlString, defaultYear, context = null) {
    const parser = new DOMParser()
    const doc = parser.parseFromString(xhtmlString, 'text/html')

    const result = {
      fechas_raw: '',
      fecha_inicio: null,
      fecha_fin: null,
      capitulo_biblico: '',
      cancion_apertura: null,
      cancion_vc: null,
      cancion_cierre: null,
      imagen: context?.zip ? extraerImagenSemana(doc, context.zip, context.fullPath) : null,
      partes: [],
    }
  
    // Fechas y capítulo
    const h1 = doc.querySelector('h1')
    const h2 = doc.querySelector('h2')
    result.fechas_raw = h1?.textContent?.trim() || ''
    result.capitulo_biblico = h2?.textContent?.trim() || ''
  
    // Parsear fechas → fecha_inicio y fecha_fin
    const fechasParsed = parsearFechas(result.fechas_raw, defaultYear)
    result.fecha_inicio = fechasParsed.inicio
    result.fecha_fin    = fechasParsed.fin

    const headings = doc.querySelectorAll('h3,h4,h5,h6')
    const canciones = []
    const partesTB  = []
    const partesSMT = []
    const partesVC  = []

        function inferirPartePorTexto(titulo, classes) {
      const lower = titulo.toLowerCase()
      const useTeal   = classes.includes('teal')
      const useGold   = classes.includes('gold')
      const useMaroon = classes.includes('maroon')

      // ── PRIORIDAD 1: color explícito siempre gana sobre texto ──
      if (useTeal) {
        let tipo = 'TB'
        if (lower.includes('perlas') || lower.includes('busquemos')) tipo = 'PE'
        else if (lower.includes('lectura')) tipo = 'LB'
        return { seccion: 'TB', tipo, requiere_ayudante: false }
      }

      if (useMaroon) {
        const tipo = inferirTipoVC(titulo)
        return { seccion: 'VC', tipo, requiere_ayudante: false }
      }

      if (useGold) {
        return { seccion: 'SMT', tipo: inferirTipoSMT(), requiere_ayudante: false }
      }

      // ── PRIORIDAD 2: fallback por texto solo si no hay color ──
      if (lower.includes('tesoros') || lower.includes('perlas') || lower.includes('lectura')) {
        let tipo = 'TB'
        if (lower.includes('perlas') || lower.includes('busquemos')) tipo = 'PE'
        else if (lower.includes('lectura')) tipo = 'LB'
        return { seccion: 'TB', tipo, requiere_ayudante: false }
      }

      if (
        lower.includes('discurso') ||
        lower.includes('empiece') ||
        lower.includes('empecemos') ||
        lower.includes('haga revisitas') ||
        lower.includes('hagamos revisitas') ||
        lower.includes('haga disc') ||
        lower.includes('hagamos disc') ||
        lower.includes('explique') ||
        lower.includes('expliquemos') ||
        lower.includes('estudiante') ||
        lower.includes('ayudante')
      ) {
        return { seccion: 'SMT', tipo: inferirTipoSMT(), requiere_ayudante: false }
      }

      if (lower.includes('vida cristiana') || lower.includes('necesidades') || lower.includes('estudio b')) {
        const tipo = inferirTipoVC(titulo)
        return { seccion: 'VC', tipo, requiere_ayudante: false }
      }

      if (/presidente|oraci[oó]n|introducci[oó]n|conclusi[oó]n/.test(lower)) {
        if (lower.includes('apertura')) return { seccion: 'APERTURA', tipo: lower.includes('oraci') ? 'ORACION' : 'P', requiere_ayudante: false }
        if (lower.includes('cierre')) return { seccion: 'CIERRE', tipo: lower.includes('oraci') ? 'ORACION_C' : 'CONCLU', requiere_ayudante: false }
      }

      return null
    }

    headings.forEach(heading => {
      const classes = heading.className || ''
      const txt = heading.textContent?.trim() || ''

      // Canciones
      if (classes.includes('music') || /canci[oó]n/i.test(txt) || txt.toLowerCase().includes('cancion')) {
        const m = txt.match(/Canci[oó]n\s+(\d+)/i)
        if (m) canciones.push(parseInt(m[1], 10))

        if (txt.toLowerCase().includes('conclusi')) {
          const mc = txt.match(/Canci[oó]n\s+(\d+)/i)
          if (mc) canciones.push(parseInt(mc[1], 10))
        }
        return
      }

      // Obtener duración del siguiente div hermano
      let duracion = null
      const nextDiv = heading.nextElementSibling
      const descTexto = nextDiv?.textContent?.trim() || ''
      if (nextDiv) {
        const dm = descTexto.match(/\((\d+)\s*min/)
        if (dm) duracion = parseInt(dm[1], 10)
      }
      if (!duracion) {
        const dm = txt.match(/\((\d+)\s*min/)
        if (dm) duracion = parseInt(dm[1], 10)
      }

      const titulo = txt.replace(/^\d+\.\s*/, '').replace(/\s*\(\d+\s*mins?\.?\)/i, '').trim()
      if (!titulo) return

      const info = inferirPartePorTexto(titulo, classes)
      if (!info) return

      const bloquesDetalle = extraerDetalleParte(heading)
      const { descripcion, referencia } = construirReferenciaYDescripcion(bloquesDetalle, info.tipo)

      const parte = {
        titulo,
        duracion_min: duracion,
        seccion: info.seccion,
        tipo: info.tipo,
        requiere_ayudante: info.requiere_ayudante,
        descripcion,
        referencia,
      }

      if (info.seccion === 'TB') {
        partesTB.push(parte)
      } else if (info.seccion === 'SMT') {
        if (parte.tipo === 'EBC_CON') {
          partesVC.push({ ...parte, tipo: 'EBC_CON' })
          partesVC.push({ ...parte, titulo: 'Lector — ' + titulo, duracion_min: null, tipo: 'LEBC', requiere_ayudante: false, descripcion: '', referencia: '' })
        } else {
          if (partesSMT.length < 4) {
            const { tipo: tipoCorregido, requiere_ayudante: reqAyu } = inferirTipoParteSMT(
              parte.titulo,
              descTexto
            )
            const detalleSMT = construirReferenciaYDescripcion(bloquesDetalle, tipoCorregido)
            partesSMT.push({
              ...parte,
              tipo: tipoCorregido,
              requiere_ayudante: reqAyu,
              descripcion: detalleSMT.descripcion,
              referencia: detalleSMT.referencia,
            })
          }
        }
      } else if (info.seccion === 'VC') {
        if (parte.tipo === 'EBC_CON') {
          partesVC.push({ ...parte, tipo: 'EBC_CON' })
          partesVC.push({ ...parte, titulo: 'Lector — ' + titulo, duracion_min: null, tipo: 'LEBC', requiere_ayudante: false, descripcion: '', referencia: '' })
        } else {
          partesVC.push(parte)
        }
      } else if (info.seccion === 'APERTURA') {
        partesTB.unshift(parte)
      } else if (info.seccion === 'CIERRE') {
        partesVC.push(parte)
      }
    })

    // Asignar canciones
    result.cancion_apertura = canciones[0] || null
    result.cancion_vc       = canciones[1] || null
    result.cancion_cierre   = canciones[2] || null

    // Asignar horarios fijos a TB
    const partesTBConHorario = partesTB.map((p, i) => ({
      ...p,
      hora_inicio: HORARIOS_TB[i]?.inicio || null,
      hora_fin:    HORARIOS_TB[i]?.fin    || null,
    }))

    // Calcular horarios SMT y VC
    const partesSMTConHorario = calcularHorariosSMT(partesSMT)

    // Rellenar SMT hasta 4 slots con partes vacías
    while (partesSMTConHorario.length < 4) {
      partesSMTConHorario.push({
        titulo: '',
        duracion_min: null,
        seccion: 'SMT',
        tipo: 'SMT_VACIO',
        requiere_ayudante: false,
        hora_inicio: null,
        hora_fin: null,
      })
    }

    const partesVCConHorario  = calcularHorariosVC(partesVC)

    // Armar partes de apertura y cierre
    const apertura = [
      { titulo: 'Presidente', tipo: 'P', seccion: 'APERTURA', duracion_min: null, hora_inicio: '19:00', hora_fin: null, requiere_ayudante: false },
      { titulo: 'Oración de apertura', tipo: 'ORACION', seccion: 'APERTURA', duracion_min: null, hora_inicio: '19:00', hora_fin: null, requiere_ayudante: false },
    ]
    const cierre = [
      { titulo: 'Palabras de conclusión', tipo: 'CONCLU', seccion: 'CIERRE', duracion_min: 3, hora_inicio: '20:37', hora_fin: '20:40', requiere_ayudante: false },
      { titulo: 'Oración de cierre', tipo: 'ORACION_C', seccion: 'CIERRE', duracion_min: null, hora_inicio: '20:40', hora_fin: null, requiere_ayudante: false },
    ]

    result.partes = [
      ...apertura,
      ...partesTBConHorario,
      ...partesSMTConHorario,
      ...partesVCConHorario,
      ...cierre,
    ].map((p, index) => ({ ...p, numero_parte: index + 1 }))

    return result
  }

  // Parsear rango de fechas del encabezado
  // Formatos: "6-12 DE JULIO", "27 DE JULIO A 2 DE AGOSTO", "31 DE AGOSTO A 6 DE SEPTIEMBRE", "28 DE DICIEMBRE DE 2026 A 3 DE ENERO DE 2027", etc.
  export const MESES_ES = {
    'ENERO': 1, 'FEBRERO': 2, 'MARZO': 3, 'ABRIL': 4, 'MAYO': 5, 'JUNIO': 6,
    'JULIO': 7, 'AGOSTO': 8, 'SEPTIEMBRE': 9, 'OCTUBRE': 10, 'NOVIEMBRE': 11, 'DICIEMBRE': 12,
    'ENE': 1, 'FEB': 2, 'MAR': 3, 'ABR': 4, 'MAY': 5, 'JUN': 6,
    'JUL': 7, 'AGO': 8, 'SEP': 9, 'OCT': 10, 'NOV': 11, 'DIC': 12
  }

  export function parsearFechas(texto, defaultYear = new Date().getFullYear()) {
    if (!texto) return { inicio: null, fin: null }

    // 1. Normalizar caracteres invisibles, non-breaking spaces y guiones tipográficos
    const t = texto
      .replace(/[\u00A0\u200B\uFEFF]/g, ' ')
      .replace(/[–—−]/g, '-')
      .replace(/\s+/g, ' ')
      .toUpperCase()
      .trim()

    // Extraer año por defecto si hay alguno explícito en el texto
    const explicitYears = Array.from(t.matchAll(/\b(20\d{2})\b/g)).map(m => parseInt(m[1], 10))
    const fallbackYear = explicitYears[0] || defaultYear

    // Caso 1: Rango entre dos meses distintos
    // Ejemplos:
    // - "28 DE DICIEMBRE DE 2026 A 3 DE ENERO DE 2027"
    // - "28 DE DICIEMBRE DE 2026 AL 3 DE ENERO DE 2027"
    // - "29 DE DICIEMBRE DE 2025 A 4 DE ENERO DE 2026"
    // - "30 DE NOVIEMBRE A 6 DE DICIEMBRE"
    // - "30 DE NOVIEMBRE AL 6 DE DICIEMBRE"
    // - "30 DE NOVIEMBRE - 6 DE DICIEMBRE"
    // - "27 DE JULIO A 2 DE AGOSTO"
    // - "27 DE JULIO AL 2 DE AGOSTO"
    // - "31 DE AGOSTO A 6 DE SEPTIEMBRE"
    const mRangoMeses = t.match(
      /(\d{1,2})\s+DE\s+([A-ZÁÉÍÓÚÑ]+)(?:\s+DE\s+(\d{4}))?\s*(?:A|AL|-)\s*(\d{1,2})\s+DE\s+([A-ZÁÉÍÓÚÑ]+)(?:\s+DE\s+(\d{4}))?/
    )
    if (mRangoMeses) {
      const d1 = parseInt(mRangoMeses[1], 10)
      const mes1 = MESES_ES[mRangoMeses[2]]
      const d2 = parseInt(mRangoMeses[4], 10)
      const mes2 = MESES_ES[mRangoMeses[5]]

      if (mes1 && mes2 && d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31) {
        let y1 = mRangoMeses[3] ? parseInt(mRangoMeses[3], 10) : fallbackYear
        let y2 = mRangoMeses[6] ? parseInt(mRangoMeses[6], 10) : (mes2 < mes1 ? y1 + 1 : y1)

        return {
          inicio: `${y1}-${String(mes1).padStart(2, '0')}-${String(d1).padStart(2, '0')}`,
          fin:    `${y2}-${String(mes2).padStart(2, '0')}-${String(d2).padStart(2, '0')}`,
        }
      }
    }

    // Caso 2: Rango dentro del mismo mes
    // Ejemplos:
    // - "2-8 DE NOVIEMBRE"
    // - "2 - 8 DE NOVIEMBRE"
    // - "2-8 DE NOVIEMBRE DE 2026"
    // - "6-12 DE JULIO"
    const mMismoMes = t.match(/(\d{1,2})\s*-\s*(\d{1,2})\s+DE\s+([A-ZÁÉÍÓÚÑ]+)(?:\s+DE\s+(\d{4}))?/)
    if (mMismoMes) {
      const d1 = parseInt(mMismoMes[1], 10)
      const d2 = parseInt(mMismoMes[2], 10)
      const mes = MESES_ES[mMismoMes[3]]
      const y = mMismoMes[4] ? parseInt(mMismoMes[4], 10) : fallbackYear

      if (mes && d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31) {
        return {
          inicio: `${y}-${String(mes).padStart(2, '0')}-${String(d1).padStart(2, '0')}`,
          fin:    `${y}-${String(mes).padStart(2, '0')}-${String(d2).padStart(2, '0')}`,
        }
      }
    }

    return { inicio: null, fin: null }
  }
  
  // ============================================================
  // Función principal exportada: recibe el File/Blob/ArrayBuffer
  // Devuelve array de semanas listas para insertar en Supabase
  // ============================================================
  export async function parsearEPUB(file) {
    // Importar PizZip dinámicamente (unificado con el generador S-140)
    const PizZip = (await import('pizzip')).default

    const buffer =
      typeof file?.arrayBuffer === 'function' ? await file.arrayBuffer() : file
    const zip = new PizZip(buffer)

    // Leer el OPF para obtener el orden de los archivos
    const opfFile = Object.keys(zip.files).find(f => f.endsWith('.opf'))
    if (!opfFile) throw new Error('No se encontró el archivo OPF en el EPUB')

    const opfContent = zip.files[opfFile].asText()
    const opfParser  = new DOMParser()
    const opfDoc     = opfParser.parseFromString(opfContent, 'text/xml')

    // Obtener spine (orden de lectura)
    const spineItems = Array.from(opfDoc.querySelectorAll('spine itemref'))
      .map(item => item.getAttribute('idref'))

    // Obtener manifest (id → href)
    const manifest = {}
    opfDoc.querySelectorAll('manifest item').forEach(item => {
      manifest[item.getAttribute('id')] = item.getAttribute('href')
    })

    // Directorio base del OPF
    const opfDir = opfFile.includes('/') ? opfFile.substring(0, opfFile.lastIndexOf('/') + 1) : ''

    // Extraer año por defecto del título o metadatos del EPUB
    const titleEl = opfDoc.querySelector('title')
    const dateEl = opfDoc.querySelector('date')
    const metaText = (titleEl?.textContent || '') + ' ' + (dateEl?.textContent || '')
    const yearMatch = metaText.match(/\b(20\d{2})\b/)
    const defaultYear = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear()

    // Filtrar solo archivos de artículos de semana (excluir portada, índice, etc.)
    // Los artículos de semana tienen estructura con h1 de fechas
    const semanas = []
    let numero = 0

    for (const idref of spineItems) {
      const href = manifest[idref]
      if (!href) continue

      const fullPath = opfDir + href
      const zipFile  = zip.files[fullPath] || zip.files[href]
      if (!zipFile || zipFile.dir) continue

      const content = zipFile.asText()

      // Solo procesar si contiene mención de mes (tolerando espacios no rompibles)
      if (!/DE[\s\u00A0]+(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)/i.test(content)) continue

      const semana = parsearSemana(content, defaultYear, { zip, fullPath })
      if (semana.fecha_inicio && semana.partes.length > 0) {
        numero++
        semanas.push({ ...semana, numero })
      }
    }

    return semanas
  }