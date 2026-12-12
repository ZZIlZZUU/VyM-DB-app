import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const BUCKET_NAME = 'programas-asamblea'

type SubtipoAC = 'con_sc' | 'con_sucursal'

interface AnioServicioInfo {
  anioInicio: number
  anioFin: number
  anioServicio: string
  sufijo: string
}

function calcularAnioServicio(fechaIso?: string, anioServicioInput?: string): AnioServicioInfo {
  if (anioServicioInput && /^\d{4}-\d{4}$/.test(anioServicioInput.trim())) {
    const [aIni, aFin] = anioServicioInput.trim().split('-').map(Number)
    return {
      anioInicio: aIni,
      anioFin: aFin,
      anioServicio: `${aIni}-${aFin}`,
      sufijo: String(aFin).slice(-2),
    }
  }

  let y: number
  let m: number
  const match = String(fechaIso || '').trim().match(/^(\d{4})-(\d{2})/)
  if (match) {
    y = parseInt(match[1], 10)
    m = parseInt(match[2], 10)
  } else {
    const now = new Date()
    y = now.getFullYear()
    m = now.getMonth() + 1
  }

  // Año de servicio JW: septiembre (9) a agosto (8)
  const anioInicio = m >= 9 ? y : y - 1
  const anioFin = anioInicio + 1
  return {
    anioInicio,
    anioFin,
    anioServicio: `${anioInicio}-${anioFin}`,
    sufijo: String(anioFin).slice(-2),
  }
}

function calcularAnioCalendario(fechaIso?: string, anioInput?: string): AnioServicioInfo {
  let y: number
  const trimmed = String(anioInput || '').trim()
  if (/^\d{4}$/.test(trimmed)) {
    y = parseInt(trimmed, 10)
  } else {
    const match = String(fechaIso || '').trim().match(/^(\d{4})/)
    y = match ? parseInt(match[1], 10) : new Date().getFullYear()
  }
  return {
    anioInicio: y,
    anioFin: y,
    anioServicio: String(y),
    sufijo: String(y).slice(-2),
  }
}

function calcularPeriodoPrograma(
  tipo: string,
  fechaIso?: string,
  anioServicioInput?: string
): AnioServicioInfo {
  if (tipo === 'asamblea_regional') {
    return calcularAnioCalendario(fechaIso, anioServicioInput)
  }
  return calcularAnioServicio(fechaIso, anioServicioInput)
}
function construirPubCode(tipo: string, subtipo: string | null, sufijo: string): string | null {
  if (tipo === 'asamblea_circuito') {
    if (subtipo === 'con_sucursal') return `ca-brpgm${sufijo}`
    if (subtipo === 'con_sc') return `ca-copgm${sufijo}`
    return null
  }
  if (tipo === 'asamblea_regional') {
    return `co-pgm${sufijo}`
  }
  return null
}

function decodeHtmlEntities(input = ''): string {
  return String(input || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function limpiarComillasTema(str = ''): string {
  return String(str || '')
    .trim()
    .replace(/^[“”"«»]+|[“”"«»]+$/g, '')
    .trim()
}

function formatearTextoBiblico(raw = ''): string {
  const limpio = decodeHtmlEntities(raw)
    .replace(/,\s*nota$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!limpio) return ''
  if (limpio === limpio.toUpperCase()) {
    const conectores = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'a', 'y'])
    return limpio
      .toLowerCase()
      .split(' ')
      .map((pal, idx) =>
        idx > 0 && conectores.has(pal)
          ? pal
          : pal.replace(/^([a-záéíóúüñ])/i, c => c.toUpperCase())
      )
      .join(' ')
  }
  return limpio
}

function normalizarHora24(horaRaw = '', esTarde = false): string {
  const m = String(horaRaw || '').trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return ''
  let h = parseInt(m[1], 10)
  const min = m[2]
  if (esTarde && h >= 1 && h <= 8) {
    h += 12
  }
  return `${String(h).padStart(2, '0')}:${min}`
}

function construirIndicaciones(
  tituloPublicacion: string,
  anioServicio: string,
  subtipo: string | null,
  tipo = 'asamblea_circuito'
) {
  if (tipo === 'asamblea_regional') {
    const nombreBuscable =
      tituloPublicacion || `Programa de la asamblea regional ${anioServicio}`
    return {
      jwLibrary: `Biblioteca → Programas → “${nombreBuscable}”`,
      jwOrg: 'jw.org → Biblioteca → Programas',
      urlCorta: 'jw.org/es/biblioteca/programas',
    }
  }

  const modalidadLabel =
    subtipo === 'con_sucursal'
      ? 'con representante de la sucursal'
      : subtipo === 'con_sc'
      ? 'con el superintendente de circuito'
      : ''
  const nombreBuscable =
    tituloPublicacion ||
    `Programa de la asamblea de circuito ${anioServicio}${modalidadLabel ? ` (${modalidadLabel})` : ''}`

  return {
    jwLibrary: `Biblioteca → Programas → “${nombreBuscable}”`,
    jwOrg: `jw.org → Biblioteca → Programas`,
    urlCorta: 'jw.org/es/biblioteca/programas',
  }
}

async function fetchPubMedia(pubCode: string) {
  const endpoints = [
    `https://b.jw-cdn.org/apis/pub-media/GETPUBMEDIALINKS?output=json&pub=${encodeURIComponent(pubCode)}&langwritten=S&alllangs=0`,
    `https://www.jw.org/apps/GETPUBMEDIALINKS?output=json&pub=${encodeURIComponent(pubCode)}&langwritten=S&alllangs=0`,
  ]
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { 'User-Agent': 'VyM-DB-App/1.0' },
      })
      if (res.ok) {
        const data = await res.json()
        if (data && (data.pubName || data.files?.S)) {
          return data
        }
      }
    } catch (_) {
      // Probar siguiente endpoint
    }
  }
  return null
}

function extraerMetaContent(html: string, propertyName: string): string {
  const regex1 = new RegExp(
    `<meta[^>]*property=["']${propertyName}["'][^>]*content=["']([^"']+)["']`,
    'i'
  )
  const regex2 = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*property=["']${propertyName}["']`,
    'i'
  )
  const m = html.match(regex1) || html.match(regex2)
  return m ? decodeHtmlEntities(m[1]) : ''
}

function extraerTemaDesdeHtml(html: string, ogDesc: string): string {
  // 1. Desde og:description ("El título de la asamblea es “...”")
  const mDesc = ogDesc.match(/[“"«]([^”"»]{3,160})[”"»]/)
  if (mDesc?.[1]) {
    return limpiarComillasTema(mDesc[1])
  }

  // 2. Desde encabezados h2 de la página de índice (excluyendo "Testigos de Jehová" y "Anote las respuestas...")
  const h2Matches = html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)
  for (const match of h2Matches) {
    const txt = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ''))
    if (
      txt &&
      !/testigos de jehov[aá]/i.test(txt) &&
      !/anote las respuestas/i.test(txt) &&
      !/seleccione un idioma/i.test(txt) &&
      txt.length >= 4
    ) {
      return limpiarComillasTema(txt)
    }
  }
  return ''
}

function extraerDetalleDesdeSubpagina(subHtml: string): {
  temaSub: string
  textoBiblico: string
  horaInicio: string
  horaFin: string
} {
  let temaSub = ''
  const h1Match = subHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  if (h1Match?.[1]) {
    const h1Text = decodeHtmlEntities(h1Match[1].replace(/<[^>]+>/g, ''))
    if (h1Text && !/seleccione un idioma/i.test(h1Text)) {
      temaSub = limpiarComillasTema(h1Text)
    }
  }

  // Quitar scripts y estilos para inspeccionar texto plano ordenado
  const stripped = subHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '\n')
  const lines = stripped
    .split('\n')
    .map(l => decodeHtmlEntities(l))
    .filter(Boolean)

  let textoBiblico = ''
  let horaInicio = ''
  let horaFin = ''

  const idxManana = lines.findIndex(l => /^mañana$/i.test(l))
  const idxTarde = lines.findIndex(l => /^tarde$/i.test(l))

  // El texto bíblico lema aparece justo antes de "Mañana" (ej. "PROVERBIOS 16:20" o "SALMO 37:4")
  if (idxManana > 0) {
    for (let i = Math.max(0, idxManana - 5); i < idxManana; i++) {
      const cand = lines[i]
      if (/\b\d{1,3}:\d{1,3}\b/.test(cand) && /[a-záéíóúñ]{3,}/i.test(cand)) {
        textoBiblico = formatearTextoBiblico(cand)
        break
      }
    }
  }

  // Hora de inicio: primera hora después de "Mañana" (ej. "9:40 Música")
  if (idxManana >= 0) {
    for (let i = idxManana + 1; i < Math.min(lines.length, idxManana + 8); i++) {
      const mHora = lines[i].match(/\b(\d{1,2}:\d{2})\b/)
      if (mHora?.[1]) {
        horaInicio = normalizarHora24(mHora[1], false)
        break
      }
    }
  }

  // Hora de conclusión: última hora encontrada después de "Tarde"
  if (idxTarde >= 0) {
    const limitEnd = Math.min(lines.length, idxTarde + 45)
    for (let i = idxTarde + 1; i < limitEnd; i++) {
      const mHora = lines[i].match(/^(\d{1,2}:\d{2})\b/)
      if (mHora?.[1]) {
        horaFin = normalizarHora24(mHora[1], true)
      }
    }
  }

  return { temaSub, textoBiblico, horaInicio, horaFin }
}

async function fetchJWOrgProgramData(pubCode: string, tipo: string, subtipo: string | null, anioServicio: string) {
  const finderUrl = `https://www.jw.org/finder?wtlocale=S&pub=${encodeURIComponent(pubCode)}`

  const [pubMedia, finderRes] = await Promise.all([
    fetchPubMedia(pubCode),
    fetch(finderUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VyM-DB-App/1.0)',
        'Accept-Language': 'es-ES,es;q=0.9',
      },
    }).catch(() => null),
  ])

  const finderOk = Boolean(finderRes && finderRes.ok)
  const finderFinalUrl = finderOk && finderRes ? finderRes.url || finderUrl : ''
  // JW.org /finder redirige a la portada (/es/) con HTTP 200 cuando un pub futuro aún no existe
  const finderEsPaginaPrograma = Boolean(
    finderFinalUrl && /\/biblioteca\/programas\/.+/i.test(finderFinalUrl)
  )
  if (!pubMedia && !finderEsPaginaPrograma) {
    return null
  }

  const esRegional = tipo === 'asamblea_regional'
  let jwOrgUrl = finderEsPaginaPrograma ? finderFinalUrl : finderUrl
  let ogTitle = ''
  let ogDesc = ''
  let ogImage = ''
  let tema = ''
  let textoBiblico = ''
  let horaInicio = esRegional ? '09:20' : '09:40'
  let horaFin = ''

  if (finderEsPaginaPrograma && finderRes) {
    const html = await finderRes.text()
    ogTitle = extraerMetaContent(html, 'og:title')
    ogDesc = extraerMetaContent(html, 'og:description')
    ogImage = extraerMetaContent(html, 'og:image')
    tema = extraerTemaDesdeHtml(html, ogDesc)
    if (!tema && ogTitle) {
      const mTitle = ogTitle.match(/[“"«]([^”"»]{3,160})[”"»]/)
      if (mTitle?.[1]) tema = limpiarComillasTema(mTitle[1])
    }

    // Seguir el sub-enlace principal del programa (en AR preferimos /viernes/) para extraer horarios y texto bíblico
    try {
      const basePath = new URL(jwOrgUrl).pathname
      const linkMatches = html.matchAll(/href="(\/es\/biblioteca\/programas\/[^"]+)"/gi)
      const subLinks: string[] = []
      for (const lm of linkMatches) {
        const href = lm[1]
        if (href && href !== basePath && href.startsWith(basePath) && !subLinks.includes(href)) {
          subLinks.push(href)
        }
      }
      const subUrl = esRegional
        ? subLinks.find(u => /\/viernes\/?$/i.test(u)) ||
          subLinks.find(u => !/informacion-asistentes/i.test(u)) ||
          subLinks[0]
        : subLinks.find(u => !/anote-las-respuestas/i.test(u)) || subLinks[0]
      if (subUrl) {
        const subRes = await fetch(`https://www.jw.org${subUrl}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; VyM-DB-App/1.0)',
            'Accept-Language': 'es-ES,es;q=0.9',
          },
        })
        if (subRes.ok) {
          const subHtml = await subRes.text()
          const detalle = extraerDetalleDesdeSubpagina(subHtml)
          if (!tema && !esRegional && detalle.temaSub) tema = detalle.temaSub
          if (!esRegional && detalle.textoBiblico) textoBiblico = detalle.textoBiblico
          if (detalle.horaInicio) horaInicio = detalle.horaInicio
          if (detalle.horaFin) horaFin = detalle.horaFin
        }
      }
    } catch (_) {
      // Continuar con los metadatos principales
    }
  }

  const tituloPublicacion =
    pubMedia?.pubName ||
    ogTitle ||
    (esRegional
      ? `Programa de la asamblea regional ${anioServicio}`
      : `Programa de la asamblea de circuito ${anioServicio}`)

  const imagenPortadaUrl = pubMedia?.pubImage?.url || ''
  const imagenUrl = ogImage || imagenPortadaUrl || ''
  const pdfUrl = pubMedia?.files?.S?.PDF?.[0]?.file?.url || ''

  return {
    pub_code: pubCode.toLowerCase(),
    tipo_asamblea: tipo,
    subtipo: esRegional ? null : subtipo,
    anio_servicio: anioServicio,
    titulo_publicacion: tituloPublicacion,
    tema: tema || null,
    texto_biblico: textoBiblico || null,
    hora_inicio: horaInicio || (esRegional ? '09:20' : '09:40'),
    hora_fin: horaFin || null,
    imagen_url: imagenUrl || null,
    imagen_portada_url: imagenPortadaUrl || null,
    jw_org_url: jwOrgUrl,
    jw_finder_url: finderUrl,
    pdf_url: pdfUrl || null,
    indicaciones_busqueda: construirIndicaciones(
      tituloPublicacion,
      anioServicio,
      esRegional ? null : subtipo,
      tipo
    ),
  }
}

async function cachearImagenEnStorage(
  adminClient: any,
  pubCode: string,
  imagenUrl: string | null
): Promise<string | null> {
  if (!imagenUrl) return null
  try {
    const imgRes = await fetch(imagenUrl)
    if (!imgRes.ok) return null
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg'
    const ext = contentType.includes('png')
      ? 'png'
      : contentType.includes('webp')
      ? 'webp'
      : 'jpg'
    const storagePath = `${pubCode.toLowerCase()}_banner.${ext}`
    const buffer = await imgRes.arrayBuffer()

    const { error: uploadErr } = await adminClient.storage
      .from(BUCKET_NAME)
      .upload(storagePath, buffer, {
        contentType,
        upsert: true,
      })

    if (uploadErr) {
      console.warn(`[fetch-programa-asamblea] Error subiendo imagen ${storagePath}:`, uploadErr.message)
      return null
    }
    return storagePath
  } catch (err: any) {
    console.warn('[fetch-programa-asamblea] Excepción descargando imagen:', err?.message)
    return null
  }
}

async function obtenerOActualizarPrograma(
  adminClient: any,
  params: { tipo: string; subtipo: string | null; fecha?: string; anio_servicio?: string; force?: boolean }
) {
  const { tipo, subtipo, fecha, anio_servicio, force = false } = params
  const infoAnio = calcularPeriodoPrograma(tipo, fecha, anio_servicio)
  const pubCode = construirPubCode(tipo, tipo === 'asamblea_regional' ? null : subtipo, infoAnio.sufijo)
  if (!pubCode) {
    return { status: 'invalid_params', error: 'Tipo o subtipo de asamblea no válido' }
  }

  // 1. Revisar caché en Supabase primero
  if (!force) {
    const { data: cached } = await adminClient
      .from('programas_asamblea')
      .select('*')
      .eq('pub_code', pubCode)
      .maybeSingle()

    if (cached) {
      return { status: 'cached', programa: cached }
    }
  }

  // 2. Consultar endpoints de JW.org
  const fetched = await fetchJWOrgProgramData(pubCode, tipo, subtipo, infoAnio.anioServicio)
  if (!fetched) {
    return {
      status: 'not_published',
      pub_code: pubCode,
      anio_servicio: infoAnio.anioServicio,
      message: `El programa ${infoAnio.anioServicio} (${pubCode}) aún no está disponible en JW.org.`,
    }
  }

  // 3. Descargar y guardar ilustración en Supabase Storage
  const storagePath = await cachearImagenEnStorage(adminClient, pubCode, fetched.imagen_url)

  const recordToSave = {
    ...fetched,
    imagen_storage_path: storagePath,
    sincronizado_en: new Date().toISOString(),
  }

  const { data: saved, error: upsertErr } = await adminClient
    .from('programas_asamblea')
    .upsert(recordToSave, { onConflict: 'pub_code' })
    .select()
    .single()

  if (upsertErr) {
    // Si la tabla todavía no existe en BD, devolver el objeto recién descargado igualmente
    console.warn('[fetch-programa-asamblea] Error guardando en BD:', upsertErr.message)
    return { status: 'fetched_no_db', programa: recordToSave }
  }

  return { status: 'fetched', programa: saved }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'No autorizado: falta encabezado Authorization' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser()
    const isServiceKey = authHeader.includes(supabaseServiceKey)
    if (!isServiceKey && (callerErr || !caller)) {
      return new Response(
        JSON.stringify({ error: 'Token de autenticación inválido' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    let body: any = {}
    if (req.method === 'POST') {
      body = await req.json().catch(() => ({}))
    }

    // MODO 1: Sincronización de catálogo (AC actual+siguiente y AR año calendario actual+siguiente)
    if (body?.sync === true) {
      const actual = calcularAnioServicio()
      const aniosAC = [
        actual.anioServicio,
        `${actual.anioInicio + 1}-${actual.anioFin + 1}`,
      ]
      const subtipos: SubtipoAC[] = ['con_sc', 'con_sucursal']
      const resultados: any[] = []

      for (const anio of aniosAC) {
        for (const subtipo of subtipos) {
          const r = await obtenerOActualizarPrograma(adminClient, {
            tipo: 'asamblea_circuito',
            subtipo,
            anio_servicio: anio,
            force: Boolean(body?.force),
          })
          if (r.programa) resultados.push(r.programa)
        }
      }

      const anioCal = new Date().getFullYear()
      for (const y of [String(anioCal), String(anioCal + 1)]) {
        const r = await obtenerOActualizarPrograma(adminClient, {
          tipo: 'asamblea_regional',
          subtipo: null,
          anio_servicio: y,
          force: Boolean(body?.force),
        })
        if (r.programa) resultados.push(r.programa)
      }

      return new Response(
        JSON.stringify({ status: 'ok', programas: resultados }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // MODO 2: Consulta puntual para una asamblea
    const tipo = body?.tipo || 'asamblea_circuito'
    const subtipo = body?.subtipo || null
    const fecha = body?.fecha
    const anioServicio = body?.anio_servicio
    const force = Boolean(body?.force)

    const result = await obtenerOActualizarPrograma(adminClient, {
      tipo,
      subtipo,
      fecha,
      anio_servicio: anioServicio,
      force,
    })

    const httpStatus = result.status === 'invalid_params' ? 400 : 200
    return new Response(JSON.stringify(result), {
      status: httpStatus,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    console.error('[fetch-programa-asamblea] Error no controlado:', err)
    return new Response(
      JSON.stringify({
        error: `Error interno en el servidor: ${err?.message || 'Desconocido'}`,
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
