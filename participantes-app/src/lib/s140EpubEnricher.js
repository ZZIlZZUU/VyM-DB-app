// src/lib/s140EpubEnricher.js — Hidratación bajo demanda de ilustraciones y detalles del EPUB para S-140
import { parsearEPUB } from './epubParser.js'
import { descargarImagenAsambleaComoDataUrl } from './programasAsamblea.js'

const epubParsedCache = new Map()

export function limpiarCacheEpubEnricher() {
  epubParsedCache.clear()
}

function normalizarTituloComparacion(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function getIssueBimestralDesdeFecha(fechaInicio = '') {
  const m = String(fechaInicio || '').match(/^(\d{4})-(\d{2})/)
  if (!m) return null
  const anio = m[1]
  const mes = parseInt(m[2], 10)
  if (!mes || mes < 1 || mes > 12) return null
  const mesImpar = mes % 2 === 0 ? mes - 1 : mes
  return `${anio}${String(mesImpar).padStart(2, '0')}`
}

function semanaYaTieneDetalle(sem) {
  if (!sem) return false
  const tieneTb = Boolean(sem.tb_desc || sem.tb_ref)
  const tieneSmt = Array.isArray(sem.smt) && sem.smt.some(p => p?.descripcion || p?.referencia)
  return tieneTb || tieneSmt
}

/**
 * Fusiona datos enriquecidos extraídos del EPUB (`imagen`, `referencia`, `descripcion`)
 * dentro del array de semanas normalizadas del S-140.
 */
export function aplicarEnriquecimientoASemanas(semanas = [], semanasParsed = []) {
  if (!Array.isArray(semanas) || semanas.length === 0) return []
  if (!Array.isArray(semanasParsed) || semanasParsed.length === 0) return semanas

  const porFechaInicio = new Map()
  for (const sp of semanasParsed) {
    const key = String(sp?.fecha_inicio || '').slice(0, 10)
    if (key) porFechaInicio.set(key, sp)
  }

  return semanas.map(sem => {
    if (!sem) return sem
    const fInicio = String(sem.fecha_inicio || '').slice(0, 10)
    const epubSem = porFechaInicio.get(fInicio)
    if (!epubSem) return sem

    const partesEpub = Array.isArray(epubSem.partes) ? epubSem.partes : []
    const tb = partesEpub.find(p => p.tipo === 'TB')
    const pe = partesEpub.find(p => p.tipo === 'PE')
    const lb = partesEpub.find(p => p.tipo === 'LB')
    const ebc = partesEpub.find(p => p.tipo === 'EBC_CON')

    const smtEpub = partesEpub.filter(p => p.seccion === 'SMT' && p.tipo !== 'SMT_VACIO')
    const vcEpub = partesEpub.filter(
      p => p.seccion === 'VC' && p.tipo !== 'EBC_CON' && p.tipo !== 'LEBC'
    )

    const smtEnriquecido = Array.isArray(sem.smt)
      ? sem.smt.map((item, idx) => {
          const itemNorm = normalizarTituloComparacion(item?.titulo)
          const match =
            smtEpub.find(ep => itemNorm && normalizarTituloComparacion(ep.titulo) === itemNorm) ||
            smtEpub[idx] ||
            null
          return {
            ...item,
            referencia: item?.referencia || match?.referencia || '',
            descripcion: item?.descripcion || match?.descripcion || '',
          }
        })
      : sem.smt

    const vcEnriquecido = Array.isArray(sem.vc)
      ? sem.vc.map((item, idx) => {
          const itemNorm = normalizarTituloComparacion(item?.titulo)
          const match =
            vcEpub.find(ep => itemNorm && normalizarTituloComparacion(ep.titulo) === itemNorm) ||
            vcEpub[idx] ||
            null
          return {
            ...item,
            referencia: item?.referencia || match?.referencia || '',
            descripcion: item?.descripcion || match?.descripcion || '',
          }
        })
      : sem.vc

    return {
      ...sem,
      imagen: sem.imagen || epubSem.imagen || null,
      tb_ref: sem.tb_ref || tb?.referencia || '',
      tb_desc: sem.tb_desc || tb?.descripcion || '',
      pe_ref: sem.pe_ref || pe?.referencia || '',
      pe_desc: sem.pe_desc || pe?.descripcion || '',
      lb_ref: sem.lb_ref || lb?.referencia || '',
      lb_desc: sem.lb_desc || lb?.descripcion || '',
      ebc_ref: sem.ebc_ref || ebc?.referencia || '',
      ebc_desc: sem.ebc_desc || ebc?.descripcion || '',
      smt: smtEnriquecido,
      vc: vcEnriquecido,
    }
  })
}

/**
 * Descarga (desde Supabase Storage `epubs` o un archivo local) y extrae imágenes y detalles
 * de las semanas necesarias para el S-140, usando caché en memoria por archivo.
 */
export async function enriquecerSemanasConEpub({
  semanas = [],
  supabaseClient = null,
  archivoLocal = null,
}) {
  if (!Array.isArray(semanas) || semanas.length === 0) {
    return {
      semanasEnriquecidas: [],
      stats: { total: 0, conImagen: 0, conDetalle: 0, epubsUsados: [], faltantes: [] },
    }
  }

  let semanasResultado = semanas
  const epubsUsados = []
  const faltantes = []

  // 1. Si se proporcionó un archivo EPUB local explícito, aplicarlo directamente
  if (archivoLocal) {
    const parsedLocal = await parsearEPUB(archivoLocal)
    semanasResultado = aplicarEnriquecimientoASemanas(semanasResultado, parsedLocal)
    if (archivoLocal?.name) {
      epubParsedCache.set(archivoLocal.name, parsedLocal)
      epubsUsados.push(archivoLocal.name)
    }
  } else if (supabaseClient) {
    // 2. Determinar qué archivos EPUB necesitamos desde Supabase Storage
    const filenamesNeeded = new Set()
    const issuesFaltantes = new Set()

    for (const s of semanasResultado) {
      if (!s) continue
      const faltaAlgo = !s.imagen || !semanaYaTieneDetalle(s)
      if (!faltaAlgo) continue
      if (s.epub_filename) {
        filenamesNeeded.add(s.epub_filename)
      } else {
        const issue = getIssueBimestralDesdeFecha(s.fecha_inicio)
        if (issue) issuesFaltantes.add(issue)
      }
    }

    // Resolver nombres de archivo por issue cuando epub_filename no venga en semana
    if (issuesFaltantes.size > 0) {
      try {
        const { data: epubsDisp } = await supabaseClient
          .from('epub_disponibles')
          .select('filename, issue')
        if (Array.isArray(epubsDisp)) {
          for (const ep of epubsDisp) {
            if (ep?.filename && (!ep.issue || issuesFaltantes.has(String(ep.issue)))) {
              filenamesNeeded.add(ep.filename)
            }
          }
        }
      } catch {
        // Ignorar fallo de consulta auxiliar
      }
    }

    // Descargar y parsear cada EPUB único requerido
    for (const filename of filenamesNeeded) {
      try {
        let parsed = epubParsedCache.get(filename)
        if (!parsed) {
          const { data: blob, error } = await supabaseClient.storage
            .from('epubs')
            .download(filename)
          if (error || !blob) {
            faltantes.push(filename)
            continue
          }
          parsed = await parsearEPUB(blob)
          epubParsedCache.set(filename, parsed)
        }
        semanasResultado = aplicarEnriquecimientoASemanas(semanasResultado, parsed)
        epubsUsados.push(filename)
      } catch {
        faltantes.push(filename)
      }
    }
  }

  const activas = semanasResultado.filter(
    s => s && !s.esAsamblea && !s.esConmemoracion && !s.esCancelada
  )
  const conImagen = semanasResultado.filter(s => Boolean(s?.imagen?.dataUrl)).length
  const conDetalle = activas.filter(semanaYaTieneDetalle).length

  return {
    semanasEnriquecidas: semanasResultado,
    stats: {
      total: semanasResultado.length,
      conImagen,
      conDetalle,
      epubsUsados,
      faltantes,
    },
  }
}

/**
 * Hidrata las imágenes de las semanas de asamblea (descargándolas desde Supabase Storage
 * como dataUrl/base64 sin CORS) para impresión PDF fiable e incrustación en Word (.docx).
 */
export async function enriquecerSemanasConAsambleas({
  semanas = [],
  supabaseClient = null,
}) {
  if (!Array.isArray(semanas) || semanas.length === 0) {
    return { semanasEnriquecidas: [], conImagenAsamblea: 0 }
  }

  let conImagenAsamblea = 0
  const semanasEnriquecidas = await Promise.all(
    semanas.map(async sem => {
      if (!sem || !sem.esAsamblea || !sem.asamblea) return sem
      if (sem.asamblea.imagen?.dataUrl || sem.asamblea.imagen?.base64) {
        conImagenAsamblea++
        return sem
      }
      if (!sem.asamblea.imagen_storage_path && !sem.asamblea.imagen_url) {
        return sem
      }

      const img = await descargarImagenAsambleaComoDataUrl(sem.asamblea, supabaseClient)
      if (!img) return sem

      conImagenAsamblea++
      return {
        ...sem,
        asamblea: {
          ...sem.asamblea,
          imagen: img,
        },
      }
    })
  )

  return { semanasEnriquecidas, conImagenAsamblea }
}
