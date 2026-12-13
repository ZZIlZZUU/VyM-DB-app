// src/lib/generadorS140Xml.js — Generador nativo OpenXML para el formulario S-140 (.docx)
import { obtenerHorariosS140, formatHora12 } from './horarios.js'
import { abreviarNombre, formatearParParticipantes } from './nombres.js'
import {
  normalizarPlantillaS140,
  resolverColoresPlantilla,
  resolverSemanasPorPagina,
} from './s140PlantillaConfig.js'
import {
  resolverDatosAsambleaEvento,
  resolverDatosConmemoracionEvento,
} from './programasAsamblea.js'

// ── Helpers de fecha y texto para el S-140 ──────────────────
export const MESES_S140 = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export const CONECTORES_MINUSCULA = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'a', 'al', 'y', 'en'])

// Sangría de espacios de no separación (NBSP) para que Word XML no colapse el espacio entre fecha y capítulos
export const SANGRIA_FECHA_CAPITULO = '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0'

/**
 * Calcula el día exacto de la reunión de entre semana (Martes por defecto,
 * o `fechaEfectiva` si la reunión fue desplazada) y lo formatea como "3 de Noviembre".
 */
export function formatearFechaReunionMartes(fechaInicio, fechaEfectiva = null) {
  const targetStr = String(fechaEfectiva || fechaInicio || '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetStr)) {
    return String(fechaInicio || '').trim()
  }

  const [y, m, d] = targetStr.split('-').map(Number)
  const utcDate = new Date(Date.UTC(y, m - 1, d))
  if (isNaN(utcDate.getTime())) return targetStr

  // Si no hay fecha efectiva explícita, calcular el martes de esa semana a partir de fecha_inicio (lunes)
  if (!fechaEfectiva) {
    const dayOfWeek = utcDate.getUTCDay() // 0 = Dom, 1 = Lun, 2 = Mar...
    const offsetToTuesday = dayOfWeek === 1 ? 1 : (2 - dayOfWeek + 7) % 7
    utcDate.setUTCDate(utcDate.getUTCDate() + offsetToTuesday)
  }

  const dia = utcDate.getUTCDate()
  const mesNombre = MESES_S140[utcDate.getUTCMonth()] || ''
  return `${dia} de ${mesNombre}`
}

/**
 * Formatea los capítulos bíblicos de la semana (ej: "JEREMÍAS 49, 50" → "Jeremías 49, 50").
 */
export function formatearCapituloBiblico(raw) {
  if (!raw) return ''
  const limpio = String(raw).trim().replace(/\s+/g, ' ')
  if (!limpio) return ''

  if (limpio === limpio.toUpperCase()) {
    return limpio
      .toLowerCase()
      .split(' ')
      .map((pal, idx) => {
        if (idx > 0 && CONECTORES_MINUSCULA.has(pal)) return pal
        return pal.replace(/^([a-záéíóúüñ])/i, c => c.toUpperCase())
      })
      .join(' ')
  }

  return limpio
}

/**
 * Construye el texto completo del encabezado de semana para el S-140 (.docx):
 * Ej: "3 de Noviembre      Jeremías 49, 50"
 */
export function formatearEncabezadoFechaS140(fechaInicio, capituloBiblico, fechaEfectiva = null) {
  const fechaMartes = formatearFechaReunionMartes(fechaInicio, fechaEfectiva)
  const capitulo = formatearCapituloBiblico(capituloBiblico)
  if (!fechaMartes) return capitulo
  if (!capitulo) return fechaMartes
  return `${fechaMartes}${SANGRIA_FECHA_CAPITULO}${capitulo}`
}

// Colores institucionales estándar S-140 (coincidentes con S140Vista.jsx)
export const COLOR_TB = '3A7E89'
export const COLOR_SMT = 'D58E00'
export const COLOR_VC = 'BE2D11'
export const COLOR_TEXTO_GRIS = '575A5D'

function formatearNombreXml(nombre, abreviar = true) {
  if (!nombre) return ''
  return abreviar ? abreviarNombre(nombre, 26) : String(nombre).trim()
}

function formatearParejaXml(p1, p2, abreviar = true) {
  if (abreviar) return formatearParParticipantes(p1, p2, 28)
  const n1 = String(p1 || '').trim()
  const n2 = String(p2 || '').trim()
  if (n1 && n2) return `${n1} / ${n2}`
  return n1 || n2 || ' / '
}

/**
 * Decodifica Base64 (con o sin prefijo data URL) a Uint8Array en navegador o Node.
 */
export function base64ToUint8Array(base64 = '') {
  const clean = String(base64 || '').replace(/^data:[^;]+;base64,/, '').trim()
  if (!clean) return new Uint8Array(0)
  if (typeof atob === 'function') {
    const bin = atob(clean)
    const arr = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
    return arr
  }
  return globalThis.Buffer ? new Uint8Array(globalThis.Buffer.from(clean, 'base64')) : new Uint8Array(0)
}

/**
 * Calcula dimensiones proporcionales en EMU (1 in = 914400 EMU) para OpenXML DrawingML.
 */
export function calcularDimensionesEmu(width = 800, height = 450, estilo = 'banner') {
  const w = Math.max(1, Number(width) || 800)
  const h = Math.max(1, Number(height) || 450)
  const maxW = estilo === 'lateral' ? 1900000 : estilo === 'asamblea' ? 5600000 : 5800000
  const maxH = estilo === 'lateral' ? 1100000 : estilo === 'asamblea' ? 2050000 : 1350000
  const scale = Math.min(maxW / w, maxH / h)
  return {
    cx: Math.max(91440, Math.round(w * scale)),
    cy: Math.max(91440, Math.round(h * scale)),
  }
}

/**
 * Escapa caracteres especiales para texto válido en OpenXML.
 */
export function xmlEscape(str = '') {
  if (str == null) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Genera el encabezado institucional para cada página física de Word:
 * - Izquierda: Nombre de la congregación (14 pt, negrita)
 * - Derecha: "Programa para la reunión de entre semana" (16.5 pt, Cambria, negrita)
 * - Línea divisoria inferior doble (thinThickSmallGap)
 */
function generarFilaEncabezadoPagina(congregacion) {
  const congEscapada = xmlEscape(congregacion || 'Congregación')
  return `<w:tr w:rsidR="00774CAF" w:rsidRPr="00774CAF">
  <w:trPr><w:cantSplit/></w:trPr>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="3225" w:type="dxa"/>
      <w:gridSpan w:val="3"/>
      <w:tcBorders><w:bottom w:val="thinThickSmallGap" w:sz="18" w:space="0" w:color="${COLOR_TEXTO_GRIS}"/></w:tcBorders>
      <w:vAlign w:val="bottom"/>
    </w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="60" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
        <w:t>${congEscapada}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="6735" w:type="dxa"/>
      <w:gridSpan w:val="3"/>
      <w:tcBorders><w:bottom w:val="thinThickSmallGap" w:sz="18" w:space="0" w:color="${COLOR_TEXTO_GRIS}"/></w:tcBorders>
      <w:vAlign w:val="bottom"/>
    </w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="60" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="right"/>
        <w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:sz w:val="33"/><w:szCs w:val="33"/><w:lang w:val="es-ES"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:sz w:val="33"/><w:szCs w:val="33"/><w:lang w:val="es-ES"/></w:rPr>
        <w:t>Programa para la reunión de entre semana</w:t>
      </w:r>
    </w:p>
  </w:tc>
</w:tr>`
}

/**
 * Fila espaciadora de altura fija sin bordes.
 */
function generarFilaEspaciador(valDxa = 144) {
  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:hRule="exact" w:val="${valDxa}"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="9960" w:type="dxa"/><w:gridSpan w:val="6"/></w:tcPr>
    <w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>
  </w:tc>
</w:tr>`
}

/**
 * Resuelve tamaños de fuente (half-points OpenXML) y alturas de fila (dxa)
 * según semanas por página, densidad y presencia de imágenes EPUB.
 */
export function resolverEscalaXml({ porPagina = 2, densidad = 'baja', tieneImagen = false } = {}) {
  if (porPagina === 1) {
    if (densidad === 'densa') {
      return {
        szFecha: '25',
        szBody: '22',
        szNombre: '23',
        szPareja: '21',
        szHora: '18',
        szDuracion: '18',
        szRol: '16',
        szBanner: '20',
        szBullet: '16',
        trHeight: 295,
        trHeightFecha: 310,
        trHeightBanner: 295,
        sepSection: 150,
        sepAfterHeader: 144,
        sepBetweenWeeks: 420,
      }
    }
    if (densidad === 'media' || tieneImagen) {
      return {
        szFecha: '26',
        szBody: '23',
        szNombre: '24',
        szPareja: '22',
        szHora: '19',
        szDuracion: '19',
        szRol: '17',
        szBanner: '21',
        szBullet: '17',
        trHeight: 350,
        trHeightFecha: 370,
        trHeightBanner: 320,
        sepSection: 200,
        sepAfterHeader: 180,
        sepBetweenWeeks: 420,
      }
    }
    return {
      szFecha: '28',
      szBody: '25',
      szNombre: '26',
      szPareja: '24',
      szHora: '21',
      szDuracion: '21',
      szRol: '19',
      szBanner: '23',
      szBullet: '19',
      trHeight: 470,
      trHeightFecha: 500,
      trHeightBanner: 400,
      sepSection: 320,
      sepAfterHeader: 240,
      sepBetweenWeeks: 420,
    }
  }

  if (densidad !== 'baja' || tieneImagen) {
    return {
      szFecha: '24',
      szBody: '22',
      szNombre: '23',
      szPareja: '21',
      szHora: '18',
      szDuracion: '18',
      szRol: '16',
      szBanner: '20',
      szBullet: '16',
      trHeight: 288,
      trHeightFecha: 288,
      trHeightBanner: 288,
      sepSection: 144,
      sepAfterHeader: 144,
      sepBetweenWeeks: 440,
    }
  }

  return {
    szFecha: '24',
    szBody: '22',
    szNombre: '23',
    szPareja: '21',
    szHora: '18',
    szDuracion: '18',
    szRol: '16',
    szBanner: '20',
    szBullet: '16',
    trHeight: 315,
    trHeightFecha: 340,
    trHeightBanner: 300,
    sepSection: 170,
    sepAfterHeader: 160,
    sepBetweenWeeks: 760,
  }
}

/**
 * Fila de encabezado de semana: Fecha de la reunión + Capítulos bíblicos a la izquierda y Presidente a la derecha.
 */
function generarFilaFechaPresidente(
  fechaTexto,
  capituloTexto,
  presidente,
  esDesplazada = false,
  abreviarNombres = true,
  escala = resolverEscalaXml()
) {
  const presAbreviado = formatearNombreXml(presidente, abreviarNombres)
  const fechaEsc = xmlEscape(fechaTexto)
  const capEsc = xmlEscape(capituloTexto)
  const presEsc = xmlEscape(presAbreviado)

  let textoColIzq = fechaEsc
  if (capEsc) {
    textoColIzq += `${SANGRIA_FECHA_CAPITULO}${capEsc}`
  }
  if (esDesplazada) {
    textoColIzq += ` (Reunión desplazada)`
  }

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeightFecha}"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="4935" w:type="dxa"/><w:gridSpan w:val="4"/><w:vAlign w:val="bottom"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b/><w:sz w:val="${escala.szFecha}"/><w:szCs w:val="${escala.szFecha}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b/><w:sz w:val="${escala.szFecha}"/><w:szCs w:val="${escala.szFecha}"/></w:rPr>
        <w:t xml:space="preserve">${textoColIzq}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="1684" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="right"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
        <w:t>Presidente:</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="3341" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${escala.szNombre}"/><w:szCs w:val="${escala.szNombre}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${escala.szNombre}"/><w:szCs w:val="${escala.szNombre}"/></w:rPr>
        <w:t>${presEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
</w:tr>`
}

/**
 * Fila de Canción + Oración (apertura o cierre).
 */
function generarFilaCancionOracion(
  hora,
  numCancion,
  oracionista,
  colorHex,
  { mostrarHorarios = true, abreviarNombres = true, escala = resolverEscalaXml() } = {}
) {
  const oracionAbreviada = formatearNombreXml(oracionista, abreviarNombres)
  const horaEsc = xmlEscape(mostrarHorarios ? hora : '')
  const cancionEsc = xmlEscape(numCancion || '')
  const oracionEsc = xmlEscape(oracionAbreviada)

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeight}"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="632" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
        <w:t>${horaEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="4303" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:color w:val="${colorHex}"/><w:sz w:val="${escala.szBullet}"/><w:szCs w:val="${escala.szBullet}"/></w:rPr>
        <w:t xml:space="preserve">● </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="${escala.szBody}"/><w:szCs w:val="${escala.szBody}"/></w:rPr>
        <w:t>Canción ${cancionEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="1684" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="right"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
        <w:t>Oración:</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="3341" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${escala.szNombre}"/><w:szCs w:val="${escala.szNombre}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${escala.szNombre}"/><w:szCs w:val="${escala.szNombre}"/></w:rPr>
        <w:t>${oracionEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
</w:tr>`
}

/**
 * Fila de Palabras de introducción o conclusión de 1 o 3 minutos.
 */
function generarFilaPalabrasPunto(
  hora,
  texto,
  colorHex,
  { mostrarHorarios = true, escala = resolverEscalaXml() } = {}
) {
  const horaEsc = xmlEscape(mostrarHorarios ? hora : '')
  const textoEsc = xmlEscape(texto)

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeight}"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="632" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
        <w:t>${horaEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="4303" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:color w:val="${colorHex}"/><w:sz w:val="${escala.szBullet}"/><w:szCs w:val="${escala.szBullet}"/></w:rPr>
        <w:t xml:space="preserve">● </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:sz w:val="${escala.szBody}"/><w:szCs w:val="${escala.szBody}"/></w:rPr>
        <w:t>${textoEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="5025" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>
  </w:tc>
</w:tr>`
}

/**
 * Fila de encabezado de sección institucional (TESOROS, MAESTROS, VIDA CRISTIANA).
 */
function generarFilaBannerSeccion(titulo, colorHex, auditorio = true, escala = resolverEscalaXml()) {
  const titEsc = xmlEscape(titulo)

  if (auditorio) {
    return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeightBanner}"/></w:trPr>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="4935" w:type="dxa"/>
      <w:gridSpan w:val="4"/>
      <w:shd w:val="clear" w:color="auto" w:fill="${colorHex}"/>
      <w:vAlign w:val="center"/>
    </w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:sz w:val="${escala.szBanner}"/><w:szCs w:val="${escala.szBanner}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="FFFFFF" w:themeColor="background1"/><w:sz w:val="${escala.szBanner}"/><w:szCs w:val="${escala.szBanner}"/></w:rPr>
        <w:t>${titEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="1684" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="3341" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
        <w:t>Auditorio principal</w:t>
      </w:r>
    </w:p>
  </w:tc>
</w:tr>`
  }

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeightBanner}"/></w:trPr>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="4935" w:type="dxa"/>
      <w:gridSpan w:val="4"/>
      <w:shd w:val="clear" w:color="auto" w:fill="${colorHex}"/>
      <w:vAlign w:val="center"/>
    </w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:sz w:val="${escala.szBanner}"/><w:szCs w:val="${escala.szBanner}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="FFFFFF" w:themeColor="background1"/><w:sz w:val="${escala.szBanner}"/><w:szCs w:val="${escala.szBanner}"/></w:rPr>
        <w:t>${titEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="5025" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>
  </w:tc>
</w:tr>`
}

/**
 * Construye párrafos `<w:p>` de detalle para densidad Media/Densa en Word XML.
 */
function generarParrafosDetalleXml(densidad, referencia, descripcion) {
  if (!densidad || densidad === 'baja') return ''

  let lineas = []
  if (densidad === 'media') {
    const txt = String(referencia || '').trim()
    if (txt) lineas = [txt]
  } else {
    const fuente = String(descripcion || referencia || '').trim()
    if (fuente) {
      lineas = fuente.split('\n').map(l => l.trim()).filter(Boolean)
    }
  }

  if (lineas.length === 0) return ''
  return lineas
    .map(
      linea => `<w:p>
      <w:pPr><w:spacing w:before="20" w:after="20" w:line="220" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>${xmlEscape(linea)}</w:t>
      </w:r>
    </w:p>`
    )
    .join('\n')
}

/**
 * Fila dinámica de parte (Tesoros, SMT, VC, EBC):
 * Contiene hora calculada, número correlativo, título, duración, etiqueta de rol, nombre(s)
 * y detalle opcional según densidad.
 */
function generarFilaParteDinamica({
  hora,
  numero,
  titulo,
  duracionTexto,
  rolLabel,
  participanteTexto,
  esPareja = false,
  mostrarHorarios = true,
  mostrarDuraciones = true,
  densidad = 'baja',
  referencia = '',
  descripcion = '',
  escala = resolverEscalaXml(),
}) {
  const horaEsc = xmlEscape(mostrarHorarios ? hora : '')
  const numEsc = xmlEscape(numero)
  const titEsc = xmlEscape(titulo)
  const durEsc = xmlEscape(duracionTexto)
  const rolEsc = xmlEscape(rolLabel)
  const partEsc = xmlEscape(participanteTexto)

  // Para parejas de participantes (Estudiante/Ayudante o Conductor/Lector) usamos tamaño ligeramente menor
  // para garantizar que los nombres no se dividan en dos renglones.
  const szVal = esPareja ? escala.szPareja : escala.szNombre
  const durRunXml =
    mostrarDuraciones && duracionTexto
      ? `<w:r>
        <w:rPr><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szDuracion}"/><w:szCs w:val="${escala.szDuracion}"/></w:rPr>
        <w:t>(${durEsc})</w:t>
      </w:r>`
      : ''
  const detalleXml = generarParrafosDetalleXml(densidad, referencia, descripcion)
  const vAlign = detalleXml ? 'top' : 'center'

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeight}"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="632" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="${vAlign}"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
        <w:t>${horaEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="4303" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="${vAlign}"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:sz w:val="${escala.szBody}"/><w:szCs w:val="${escala.szBody}"/></w:rPr>
        <w:t xml:space="preserve">${numEsc}. ${titEsc}${durRunXml ? ' ' : ''}</w:t>
      </w:r>
      ${durRunXml}
    </w:p>
    ${detalleXml}
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="1684" w:type="dxa"/><w:vAlign w:val="${vAlign}"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="right"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szRol}"/><w:szCs w:val="${escala.szRol}"/></w:rPr>
        <w:t>${rolEsc}:</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="3341" w:type="dxa"/><w:vAlign w:val="${vAlign}"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${szVal}"/><w:szCs w:val="${szVal}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="${szVal}"/><w:szCs w:val="${szVal}"/></w:rPr>
        <w:t>${partEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
</w:tr>`
}

/**
 * Fila de Canción intermedia de Vida Cristiana (solo hora y número de canción).
 */
function generarFilaCancionVC(
  hora,
  numCancion,
  colorVcHex = COLOR_VC,
  { mostrarHorarios = true, escala = resolverEscalaXml() } = {}
) {
  const horaEsc = xmlEscape(mostrarHorarios ? hora : '')
  const cancionEsc = xmlEscape(numCancion || '')

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="${escala.trHeight}"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="632" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="${escala.szHora}"/><w:szCs w:val="${escala.szHora}"/></w:rPr>
        <w:t>${horaEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="4303" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:color w:val="${colorVcHex}"/><w:sz w:val="${escala.szBullet}"/><w:szCs w:val="${escala.szBullet}"/></w:rPr>
        <w:t xml:space="preserve">● </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="${escala.szBody}"/><w:szCs w:val="${escala.szBody}"/></w:rPr>
        <w:t>Canción ${cancionEsc}</w:t>
      </w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="5025" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>
  </w:tc>
</w:tr>`
}

/**
 * Genera el bloque `<w:drawing>` OpenXML incrustado en una fila `<w:tr>` para la ilustración EPUB.
 */
function generarFilaImagenXml({ rId, imagen, estilo = 'banner', docPrId = 100 }) {
  if (!rId || !imagen) return ''
  const { cx, cy } = calcularDimensionesEmu(imagen.width, imagen.height, estilo)
  const nombreEsc = xmlEscape(imagen.filename || `ilustracion_${docPrId}.jpg`)
  const pie = String(imagen.caption || imagen.alt || '').trim()

  const drawingXml = `<w:r>
    <w:rPr><w:noProof/></w:rPr>
    <w:drawing>
      <wp:inline distT="0" distB="0" distL="0" distR="0">
        <wp:extent cx="${cx}" cy="${cy}"/>
        <wp:effectExtent l="0" t="0" r="0" b="0"/>
        <wp:docPr id="${docPrId}" name="${nombreEsc}"/>
        <wp:cNvGraphicFramePr>
          <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
        </wp:cNvGraphicFramePr>
        <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:nvPicPr>
                <pic:cNvPr id="${docPrId}" name="${nombreEsc}"/>
                <pic:cNvPicPr/>
              </pic:nvPicPr>
              <pic:blipFill>
                <a:blip r:embed="${rId}"/>
                <a:stretch><a:fillRect/></a:stretch>
              </pic:blipFill>
              <pic:spPr>
                <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              </pic:spPr>
            </pic:pic>
          </a:graphicData>
        </a:graphic>
      </wp:inline>
    </w:drawing>
  </w:r>`

  if (estilo === 'lateral') {
    return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="3225" w:type="dxa"/><w:gridSpan w:val="3"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr>
      ${drawingXml}
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="6735" w:type="dxa"/><w:gridSpan w:val="3"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:before="20" w:after="20" w:line="220" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>
        <w:t>ILUSTRACIÓN DEL PROGRAMA</w:t>
      </w:r>
    </w:p>
    ${
      pie
        ? `<w:p>
      <w:pPr><w:spacing w:before="0" w:after="40" w:line="220" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:i/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>${xmlEscape(pie)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
  </w:tc>
</w:tr>`
  }

  return `<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="9960" w:type="dxa"/><w:gridSpan w:val="6"/><w:vAlign w:val="center"/></w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:before="40" w:after="${pie ? '20' : '60'}" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      ${drawingXml}
    </w:p>
    ${
      pie
        ? `<w:p>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="220" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:i/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>
        <w:t>${xmlEscape(pie)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
  </w:tc>
</w:tr>`
}

/**
 * Genera el bloque de aviso oficial cuando la semana es Asamblea o Reunión Cancelada.
 * Si la asamblea cuenta con datos del programa oficial (modalidad, tema, ilustración,
 * fecha/hora e indicaciones JW Library / JW.org), construye una tarjeta enriquecida.
 */
function generarFilasAvisoOficial(semana, fechaTexto, capituloTexto, tpl = null, opcionesXml = {}) {
  const esAsamb = semana.esAsamblea
  const esConm = semana.esConmemoracion
  const esMonocromo = tpl?.paletaId === 'monocromo'

  if (esConm) {
    const conm =
      semana.conmemoracion ||
      (semana.evento ? resolverDatosConmemoracionEvento(semana.evento) : null)
    const fillCard = esMonocromo ? 'F4F4F5' : 'FFF1F2'
    const borderColor = esMonocromo ? 'A1A1AA' : 'FDA4AF'
    const accentTextColor = esMonocromo ? '3F3F46' : '9F1239'
    const tituloConm =
      conm?.titulo_evento || semana.tb_titulo || 'Conmemoración de la muerte de Cristo'

    const fechaHoraPartes = []
    if (conm?.fecha_legible) {
      const fCap = conm.fecha_legible.charAt(0).toUpperCase() + conm.fecha_legible.slice(1)
      fechaHoraPartes.push(fCap)
    }
    if (conm?.hora_inicio_12) {
      fechaHoraPartes.push(`Hora: ${conm.hora_inicio_12}`)
    }
    const fechaHoraLinea = fechaHoraPartes.join('  •  ')

    return `${generarFilaFechaPresidente(fechaTexto, capituloTexto, '', false)}
${generarFilaEspaciador(80)}
<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:hRule="atLeast" w:val="1800"/></w:trPr>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="9960" w:type="dxa"/>
      <w:gridSpan w:val="6"/>
      <w:tcBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
      </w:tcBorders>
      <w:shd w:val="clear" w:color="auto" w:fill="${fillCard}"/>
      <w:tcMar>
        <w:top w:w="180" w:type="dxa"/>
        <w:left w:w="220" w:type="dxa"/>
        <w:bottom w:w="180" w:type="dxa"/>
        <w:right w:w="220" w:type="dxa"/>
      </w:tcMar>
      <w:vAlign w:val="center"/>
    </w:tcPr>
    <w:p>
      <w:pPr><w:spacing w:after="40" w:line="220" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${accentTextColor}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>CONMEMORACIÓN</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:after="50" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
        <w:t>${xmlEscape(tituloConm)}</w:t>
      </w:r>
    </w:p>
    ${
      fechaHoraLinea
        ? `<w:p>
      <w:pPr><w:spacing w:after="40" w:line="220" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
        <w:t>${xmlEscape(fechaHoraLinea)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
    ${
      conm?.lugar
        ? `<w:p>
      <w:pPr><w:spacing w:after="40" w:line="220" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr>
        <w:t xml:space="preserve">Lugar: </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr>
        <w:t>${xmlEscape(conm.lugar)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
    <w:p>
      <w:pPr><w:spacing w:after="${conm?.descripcion ? '40' : '0'}" w:line="220" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>Evento especial — Sin reunión ordinaria de entre semana</w:t>
      </w:r>
    </w:p>
    ${
      conm?.descripcion
        ? `<w:p>
      <w:pPr><w:spacing w:after="0" w:line="220" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
        <w:t>${xmlEscape(conm.descripcion)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
  </w:tc>
</w:tr>`
  }

  const asamblea = esAsamb
    ? semana.asamblea || (semana.evento ? resolverDatosAsambleaEvento(semana.evento) : null)
    : null
  const esAsambleaEnriquecida = Boolean(
    asamblea &&
      (asamblea.tienePrograma ||
        asamblea.subtipo ||
        asamblea.hora_inicio ||
        asamblea.lugar ||
        asamblea.imagen?.base64 ||
        asamblea.imagen?.dataUrl)
  )

  if (esAsamb && esAsambleaEnriquecida) {
    const esReg = Boolean(asamblea.esRegional)
    const fillCard = esMonocromo ? 'F4F4F5' : esReg ? 'EFF6FF' : 'F5F0FA'
    const borderColor = esMonocromo ? 'A1A1AA' : esReg ? '93C5FD' : 'D8B4FE'
    const accentTextColor = esMonocromo ? '3F3F46' : esReg ? '075985' : '6B21A8'

    const subtituloTipo = [
      esReg ? 'ASAMBLEA REGIONAL' : 'ASAMBLEA DE CIRCUITO',
      !esReg && asamblea.subtipo_label ? asamblea.subtipo_label.toUpperCase() : '',
      asamblea.anio_servicio ? `(${asamblea.anio_servicio})` : '',
    ]
      .filter(Boolean)
      .join(' · ')

    const tituloPrincipal = asamblea.tema
      ? `“${asamblea.tema}”`
      : semana.tb_titulo || asamblea.titulo_evento || (esReg ? 'ASAMBLEA REGIONAL' : 'ASAMBLEA DE CIRCUITO')

    const fechaHoraPartes = []
    if (asamblea.fecha_legible) {
      const fCap = asamblea.fecha_legible.charAt(0).toUpperCase() + asamblea.fecha_legible.slice(1)
      fechaHoraPartes.push(fCap)
    }
    if (asamblea.hora_inicio_12) {
      fechaHoraPartes.push(`Inicio: ${asamblea.hora_inicio_12}`)
    }
    const fechaHoraLinea = fechaHoraPartes.join('  •  ')

    const imgObj = asamblea.imagen || semana.imagen
    let parrafoImagen = ''
    if (tpl?.mostrarImagenAsamblea !== false && opcionesXml?.imageRId && imgObj) {
      const { cx, cy } = calcularDimensionesEmu(imgObj.width || 1200, imgObj.height || 600, 'asamblea')
      const docPrId = opcionesXml.docPrId || 200
      const nombreEsc = xmlEscape(imgObj.filename || `asamblea_${docPrId}.jpg`)
      parrafoImagen = `<w:p>
      <w:pPr>
        <w:spacing w:before="80" w:after="120" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:noProof/></w:rPr>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0">
            <wp:extent cx="${cx}" cy="${cy}"/>
            <wp:effectExtent l="0" t="0" r="0" b="0"/>
            <wp:docPr id="${docPrId}" name="${nombreEsc}"/>
            <wp:cNvGraphicFramePr>
              <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
            </wp:cNvGraphicFramePr>
            <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:nvPicPr>
                    <pic:cNvPr id="${docPrId}" name="${nombreEsc}"/>
                    <pic:cNvPicPr/>
                  </pic:nvPicPr>
                  <pic:blipFill>
                    <a:blip r:embed="${opcionesXml.imageRId}"/>
                    <a:stretch><a:fillRect/></a:stretch>
                  </pic:blipFill>
                  <pic:spPr>
                    <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                    <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                  </pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>
    </w:p>`
    }

    const parrafosIndicaciones = asamblea.indicaciones_busqueda
      ? `<w:p>
      <w:pPr>
        <w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="${borderColor}"/></w:pBdr>
        <w:spacing w:before="100" w:after="20" w:line="220" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>
        <w:t>CÓMO ENCONTRAR EL PROGRAMA</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:before="0" w:after="20" w:line="220" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t xml:space="preserve">JW Library: </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>${xmlEscape(asamblea.indicaciones_busqueda.jwLibrary)}</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:before="0" w:after="20" w:line="220" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t xml:space="preserve">JW.org: </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>${xmlEscape(`${asamblea.indicaciones_busqueda.jwOrg} (${asamblea.indicaciones_busqueda.urlCorta})`)}</w:t>
      </w:r>
    </w:p>`
      : ''

    return `${generarFilaFechaPresidente(fechaTexto, capituloTexto, '', false)}
${generarFilaEspaciador(80)}
<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:hRule="atLeast" w:val="5650"/></w:trPr>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="9960" w:type="dxa"/>
      <w:gridSpan w:val="6"/>
      <w:tcBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/>
      </w:tcBorders>
      <w:shd w:val="clear" w:color="auto" w:fill="${fillCard}"/>
      <w:tcMar>
        <w:top w:w="160" w:type="dxa"/>
        <w:left w:w="220" w:type="dxa"/>
        <w:bottom w:w="160" w:type="dxa"/>
        <w:right w:w="220" w:type="dxa"/>
      </w:tcMar>
      <w:vAlign w:val="center"/>
    </w:tcPr>
    ${parrafoImagen}
    <w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="220" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${accentTextColor}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>${xmlEscape(subtituloTipo)}</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:spacing w:after="30" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
        <w:t>${xmlEscape(tituloPrincipal)}</w:t>
      </w:r>
    </w:p>
    ${
      asamblea.texto_biblico
        ? `<w:p>
      <w:pPr>
        <w:spacing w:after="60" w:line="220" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:i/><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr>
        <w:t>${xmlEscape(asamblea.texto_biblico)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
    ${
      fechaHoraLinea
        ? `<w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="220" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
        <w:t>${xmlEscape(fechaHoraLinea)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
    ${
      asamblea.lugar
        ? `<w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="220" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr>
        <w:t xml:space="preserve">Lugar: </w:t>
      </w:r>
      <w:r>
        <w:rPr><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr>
        <w:t>${xmlEscape(asamblea.lugar)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
    <w:p>
      <w:pPr>
        <w:spacing w:after="${asamblea.descripcion ? '40' : '20'}" w:line="220" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>
        <w:t>Evento especial — Sin reunión ordinaria de entre semana</w:t>
      </w:r>
    </w:p>
    ${
      asamblea.descripcion
        ? `<w:p>
      <w:pPr>
        <w:spacing w:after="40" w:line="220" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
        <w:t>${xmlEscape(asamblea.descripcion)}</w:t>
      </w:r>
    </w:p>`
        : ''
    }
    ${parrafosIndicaciones}
  </w:tc>
</w:tr>`
  }

  const tituloEvento = semana.tb_titulo || (esAsamb ? 'ASAMBLEA DE CIRCUITO' : 'REUNIÓN CANCELADA')
  const subtitulo = esAsamb
    ? 'Evento Especial — Sin reunión ordinaria de entre semana'
    : 'Aviso Oficial'
  const desc = semana.evento?.descripcion || ''

  return `${generarFilaFechaPresidente(fechaTexto, capituloTexto, '', false)}
<w:tr>
  <w:tblPrEx><w:tblBorders><w:bottom w:val="nil"/></w:tblBorders></w:tblPrEx>
  <w:trPr><w:cantSplit/><w:trHeight w:val="1200"/></w:trPr>
  <w:tc>
    <w:tcPr>
      <w:tcW w:w="9960" w:type="dxa"/>
      <w:gridSpan w:val="6"/>
      <w:shd w:val="clear" w:color="auto" w:fill="${esAsamb ? 'F3EEF9' : 'F4F4F5'}"/>
      <w:vAlign w:val="center"/>
    </w:tcPr>
    <w:p>
      <w:pPr>
        <w:spacing w:after="60" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:color w:val="${COLOR_TEXTO_GRIS}"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
        <w:t>${xmlEscape(subtitulo.toUpperCase())}</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:spacing w:after="60" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
        <w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
        <w:t>${xmlEscape(tituloEvento)}</w:t>
      </w:r>
    </w:p>
    ${desc ? `<w:p>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
        <w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      </w:pPr>
      <w:r>
        <w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
        <w:t>${xmlEscape(desc)}</w:t>
      </w:r>
    </w:p>` : ''}
  </w:tc>
</w:tr>`
}

/**
 * Genera el conjunto completo de filas OpenXML de una semana ordinaria.
 * Aplica:
 * - Omisión de filas vacías
 * - Numeración correlativa automática (4, 5, 6, 7, 8...)
 * - Horarios y duraciones reales calculados
 * - Abreviación inteligente de nombres y opciones de plantilla S-140
 */
export function generarFilasSemanaXml(
  semana,
  config = null,
  plantilla = null,
  opcionesXml = {}
) {
  if (!semana) return ''

  const tpl = normalizarPlantillaS140(plantilla || config?.s140Plantilla)
  const colores = resolverColoresPlantilla(tpl)
  const { mostrarHorarios, mostrarDuraciones, abreviarNombres, densidad } = tpl
  const porPagina = opcionesXml?.porPagina || resolverSemanasPorPagina(tpl)
  const tieneImagen = Boolean(tpl.mostrarImagenesEpub && opcionesXml?.imageRId && semana.imagen)
  const escala = resolverEscalaXml({ porPagina, densidad, tieneImagen })

  const fechaTexto = semana.fecha_reunion ||
    (semana.fecha_inicio
      ? formatearFechaReunionMartes(
          semana.fecha_inicio,
          semana.esDesplazada ? semana.fecha_efectiva : null
        )
      : '')

  const capituloTexto = formatearCapituloBiblico(semana.capitulo_biblico)

  // 1. Caso especial: Asamblea, Conmemoración o Reunión Cancelada
  if (semana.esAsamblea || semana.esConmemoracion || semana.esCancelada) {
    return generarFilasAvisoOficial(semana, fechaTexto, capituloTexto, tpl, opcionesXml)
  }

  // 2. Horarios y filtrado de partes reales
  const horarios = obtenerHorariosS140(semana, config || '19:00')
  const smtPartes = (semana.smt || []).filter(p => p && p.titulo && String(p.titulo).trim() !== '').slice(0, 4)
  const vcPartes = (semana.vc || []).filter(p => p && p.titulo && String(p.titulo).trim() !== '').slice(0, 2)

  let numeroCorrelativo = 4

  const filas = []

  // Fila 1: Fecha de reunión + Capítulos + Presidente
  filas.push(
    generarFilaFechaPresidente(
      fechaTexto,
      capituloTexto,
      semana.presidente,
      semana.esDesplazada,
      abreviarNombres,
      escala
    )
  )

  // Ilustración semanal EPUB (si aplica y se incrustó relación de imagen)
  if (tieneImagen) {
    filas.push(
      generarFilaImagenXml({
        rId: opcionesXml.imageRId,
        imagen: semana.imagen,
        estilo: tpl.estiloImagenEpub,
        docPrId: opcionesXml.docPrId || 100,
      })
    )
  }

  // Apertura: Canción y Oración
  filas.push(
    generarFilaCancionOracion(
      horarios.apertura.cancion,
      semana.can_ap,
      semana.oracion_ap,
      colores.tbHex,
      { mostrarHorarios, abreviarNombres, escala }
    )
  )

  // Palabras de introducción
  filas.push(
    generarFilaPalabrasPunto(
      horarios.apertura.intro,
      mostrarDuraciones ? 'Palabras de introducción (1 min.)' : 'Palabras de introducción',
      colores.tbHex,
      { mostrarHorarios, escala }
    )
  )

  // Espaciador fino
  filas.push(generarFilaEspaciador(escala.sepSection))

  // ── SECCIÓN 1: TESOROS DE LA BIBLIA ──
  filas.push(generarFilaBannerSeccion('TESOROS DE LA BIBLIA', colores.tbHex, true, escala))

  filas.push(
    generarFilaParteDinamica({
      hora: horarios.tb.discurso,
      numero: 1,
      titulo: semana.tb_titulo || 'Discurso de Tesoros',
      duracionTexto: '10 mins.',
      rolLabel: 'Conductor',
      participanteTexto: formatearNombreXml(semana.tb_cond, abreviarNombres),
      esPareja: false,
      mostrarHorarios,
      mostrarDuraciones,
      densidad,
      referencia: semana.tb_ref,
      descripcion: semana.tb_desc,
      escala,
    })
  )

  filas.push(
    generarFilaParteDinamica({
      hora: horarios.tb.perlas,
      numero: 2,
      titulo: 'Busquemos perlas escondidas',
      duracionTexto: '10 mins.',
      rolLabel: 'Conductor',
      participanteTexto: formatearNombreXml(semana.pe_cond, abreviarNombres),
      esPareja: false,
      mostrarHorarios,
      mostrarDuraciones,
      densidad,
      referencia: semana.pe_ref,
      descripcion: semana.pe_desc,
      escala,
    })
  )

  filas.push(
    generarFilaParteDinamica({
      hora: horarios.tb.lectura,
      numero: 3,
      titulo: 'Lectura de la Biblia',
      duracionTexto: '4 mins.',
      rolLabel: 'Estudiante',
      participanteTexto: formatearNombreXml(semana.lb_est, abreviarNombres),
      esPareja: false,
      mostrarHorarios,
      mostrarDuraciones,
      densidad,
      referencia: semana.lb_ref,
      descripcion: semana.lb_desc,
      escala,
    })
  )

  filas.push(generarFilaEspaciador(escala.sepSection))

  // ── SECCIÓN 2: SEAMOS MEJORES MAESTROS ──
  filas.push(generarFilaBannerSeccion('SEAMOS MEJORES MAESTROS', colores.smtHex, true, escala))

  smtPartes.forEach((p, idx) => {
    const num = numeroCorrelativo++
    const horaLabel = horarios.smtHoras[idx] || (p.hora_inicio ? formatHora12(p.hora_inicio) : '7:XX')
    const duracionLabel = p.duracion_min ? `${p.duracion_min} mins.` : 'X mins.'
    const tieneAyudante = Boolean(p.ayu && String(p.ayu).trim() !== '')

    let participanteTexto
    if (tieneAyudante) {
      participanteTexto = formatearParejaXml(p.est, p.ayu, abreviarNombres)
    } else if (p.est) {
      participanteTexto = formatearNombreXml(p.est, abreviarNombres)
    } else {
      participanteTexto = ' / '
    }

    const rolLabel = tieneAyudante || !p.est ? 'Estudiante/Ayudante' : 'Estudiante'

    filas.push(
      generarFilaParteDinamica({
        hora: horaLabel,
        numero: num,
        titulo: p.titulo,
        duracionTexto: duracionLabel,
        rolLabel,
        participanteTexto,
        esPareja: tieneAyudante,
        mostrarHorarios,
        mostrarDuraciones,
        densidad,
        referencia: p.referencia,
        descripcion: p.descripcion,
        escala,
      })
    )
  })

  filas.push(generarFilaEspaciador(escala.sepSection))

  // ── SECCIÓN 3: NUESTRA VIDA CRISTIANA ──
  filas.push(generarFilaBannerSeccion('NUESTRA VIDA CRISTIANA', colores.vcHex, false, escala))

  // Canción de Vida Cristiana
  filas.push(
    generarFilaCancionVC(horarios.vc.cancion, semana.can_vc, colores.vcHex, {
      mostrarHorarios,
      escala,
    })
  )

  vcPartes.forEach((v, idx) => {
    const num = numeroCorrelativo++
    const horaLabel = horarios.vc.partesHoras[idx] || (idx === 0 ? '7:50' : v.hora_inicio ? formatHora12(v.hora_inicio) : '8:XX')
    const duracionLabel = v.duracion_min ? `${v.duracion_min} mins.` : 'XX mins.'

    filas.push(
      generarFilaParteDinamica({
        hora: horaLabel,
        numero: num,
        titulo: v.titulo,
        duracionTexto: duracionLabel,
        rolLabel: 'Conductor',
        participanteTexto: formatearNombreXml(v.cond, abreviarNombres),
        esPareja: false,
        mostrarHorarios,
        mostrarDuraciones,
        densidad,
        referencia: v.referencia,
        descripcion: v.descripcion,
        escala,
      })
    )
  })

  // Estudio Bíblico de la Congregación o Discurso de Servicio (Visita SC)
  const numEBC = numeroCorrelativo
  const horaEbc = horarios.vc.ebcHora || (semana.ebc_hora_inicio ? formatHora12(semana.ebc_hora_inicio) : '8:XX')

  if (semana.esVisitaSC) {
    filas.push(
      generarFilaParteDinamica({
        hora: horaEbc,
        numero: numEBC,
        titulo: 'Discurso de servicio',
        duracionTexto: '30 mins.',
        rolLabel: 'Discursante',
        participanteTexto: formatearNombreXml(
          semana.ebc_cond || 'Superintendente de Circuito',
          abreviarNombres
        ),
        esPareja: false,
        mostrarHorarios,
        mostrarDuraciones,
        densidad: 'baja',
        escala,
      })
    )
  } else {
    const tieneLector = Boolean(semana.ebc_lect && String(semana.ebc_lect).trim() !== '')
    let ebcPartTexto
    if (semana.ebc_cond || semana.ebc_lect) {
      ebcPartTexto = formatearParejaXml(semana.ebc_cond, semana.ebc_lect, abreviarNombres)
    } else {
      ebcPartTexto = ' / '
    }

    filas.push(
      generarFilaParteDinamica({
        hora: horaEbc,
        numero: numEBC,
        titulo: 'Estudio bíblico de la congregación',
        duracionTexto: '30 mins.',
        rolLabel: 'Conductor/Lector',
        participanteTexto: ebcPartTexto,
        esPareja: tieneLector,
        mostrarHorarios,
        mostrarDuraciones,
        densidad,
        referencia: semana.ebc_ref,
        descripcion: semana.ebc_desc,
        escala,
      })
    )
  }

  // Palabras de conclusión
  filas.push(
    generarFilaPalabrasPunto(
      horarios.cierre.conclu,
      mostrarDuraciones ? 'Palabras de conclusión (3 min.)' : 'Palabras de conclusión',
      colores.vcHex,
      { mostrarHorarios, escala }
    )
  )

  // Canción de cierre y oración final
  filas.push(
    generarFilaCancionOracion(
      horarios.cierre.cancion,
      semana.can_ci,
      semana.oracion_ci,
      colores.vcHex,
      { mostrarHorarios, abreviarNombres, escala }
    )
  )

  return filas.join('\n')
}

/**
 * Construye el OpenXML completo para el cuerpo de `word/document.xml`.
 * Agrupa las semanas en bloques de 1 o 2 por hoja Letter según la plantilla.
 */
export function generarDocumentoXml(
  semanas = [],
  congregacion = '',
  config = null,
  plantilla = null,
  opcionesXml = {}
) {
  if (!semanas || semanas.length === 0) {
    return `<w:tbl>
  <w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr>
  <w:tblGrid><w:gridCol w:w="9960"/></w:tblGrid>
  <w:tr><w:tc><w:tcPr><w:tcW w:w="9960" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>No hay semanas disponibles para generar el formulario S-140.</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>`
  }

  const tpl = normalizarPlantillaS140(plantilla || config?.s140Plantilla)
  const porPagina = resolverSemanasPorPagina(tpl)
  const imageRelsMap = opcionesXml?.imageRelsMap || new Map()

  const paginas = []
  for (let i = 0; i < semanas.length; i += porPagina) {
    paginas.push(semanas.slice(i, i + porPagina))
  }

  const bloquesXml = []

  paginas.forEach((semanasPagina, idx) => {
    const esPrimeraPagina = idx === 0

    // Si no es la primera página, forzamos un salto de página duro antes de la siguiente hoja
    if (!esPrimeraPagina) {
      bloquesXml.push(
        `<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>`
      )
    }

    // Tabla física de la página
    const filasTabla = []

    const idxGlobal1 = idx * porPagina
    const semana1 = semanasPagina[0]
    const semana2 = porPagina === 2 ? semanasPagina[1] : null
    const paginaTieneImagen = Boolean(
      tpl.mostrarImagenesEpub &&
        (imageRelsMap.has(idxGlobal1) || (semana2 && imageRelsMap.has(idxGlobal1 + 1)))
    )
    const escalaPagina = resolverEscalaXml({
      porPagina,
      densidad: tpl.densidad,
      tieneImagen: paginaTieneImagen,
    })

    // 1. Encabezado institucional de la página (Congregación + Título)
    filasTabla.push(generarFilaEncabezadoPagina(congregacion))
    filasTabla.push(generarFilaEspaciador(escalaPagina.sepAfterHeader))

    // 2. Primera semana de la página
    filasTabla.push(
      generarFilasSemanaXml(semana1, config, tpl, {
        imageRId: imageRelsMap.get(idxGlobal1) || null,
        docPrId: 100 + idxGlobal1,
        porPagina,
      })
    )

    // 3. Segunda semana de la página (si existe)
    if (semana2) {
      const idxGlobal2 = idxGlobal1 + 1
      // Espaciador amplio entre las dos semanas antes de la cabecera de Fecha y Textos
      filasTabla.push(generarFilaEspaciador(escalaPagina.sepBetweenWeeks))
      filasTabla.push(
        generarFilasSemanaXml(semana2, config, tpl, {
          imageRId: imageRelsMap.get(idxGlobal2) || null,
          docPrId: 100 + idxGlobal2,
          porPagina,
        })
      )
    }

    const tablaXml = `<w:tbl>
  <w:tblPr>
    <w:tblStyle w:val="Tablaconcuadrcula1"/>
    <w:tblW w:w="0" w:type="auto"/>
    <w:tblBorders>
      <w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/>
    </w:tblBorders>
  </w:tblPr>
  <w:tblGrid>
    <w:gridCol w:w="617"/>
    <w:gridCol w:w="15"/>
    <w:gridCol w:w="2593"/>
    <w:gridCol w:w="1710"/>
    <w:gridCol w:w="1684"/>
    <w:gridCol w:w="3341"/>
  </w:tblGrid>
  ${filasTabla.join('\n')}
</w:tbl>`

    bloquesXml.push(tablaXml)
  })

  return bloquesXml.join('\n')
}

function registrarTiposContenidoImagen(zip, extensionesUsadas) {
  if (!extensionesUsadas || extensionesUsadas.size === 0) return
  const ctFile = zip.file('[Content_Types].xml')
  if (!ctFile) return
  let ctXml = ctFile.asText()

  const mimeMap = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
  }

  for (const ext of extensionesUsadas) {
    const mime = mimeMap[ext]
    if (!mime) continue
    const extRegex = new RegExp(`<Default[^>]*Extension=["']${ext}["']`, 'i')
    if (!extRegex.test(ctXml)) {
      ctXml = ctXml.replace(
        '</Types>',
        `<Default Extension="${ext}" ContentType="${mime}"/></Types>`
      )
    }
  }
  zip.file('[Content_Types].xml', ctXml)
}

function insertarImagenesEnZip(zip, semanas = [], tpl) {
  const imageRelsMap = new Map()
  const permiteEpub = Boolean(tpl?.mostrarImagenesEpub)
  const permiteAsamblea = tpl?.mostrarImagenAsamblea !== false
  if ((!permiteEpub && !permiteAsamblea) || !Array.isArray(semanas) || semanas.length === 0) {
    return imageRelsMap
  }

  const relsPath = 'word/_rels/document.xml.rels'
  const relsFile = zip.file(relsPath)
  if (!relsFile) return imageRelsMap

  let relsXml = relsFile.asText()
  const existingIds = Array.from(relsXml.matchAll(/Id="rId(\d+)"/g)).map(m => parseInt(m[1], 10))
  let nextId = existingIds.length > 0 ? Math.max(...existingIds) + 1 : 20

  const extensionesUsadas = new Set()
  const nuevasRelaciones = []

  semanas.forEach((sem, idx) => {
    if (!sem || sem.esCancelada || sem.esConmemoracion) return
    let img
    if (sem.esAsamblea) {
      if (!permiteAsamblea) return
      img = sem.asamblea?.imagen || sem.imagen || null
    } else {
      if (!permiteEpub) return
      img = sem.imagen || null
    }
    const base64Fuente = img?.base64 || img?.dataUrl
    if (!base64Fuente) return

    const bytes = base64ToUint8Array(base64Fuente)
    if (!bytes || bytes.length === 0) return

    const extFromMime =
      img?.mimeType === 'image/png'
        ? 'png'
        : img?.mimeType === 'image/webp'
        ? 'webp'
        : img?.mimeType === 'image/gif'
        ? 'gif'
        : 'jpg'
    const extFromName = (img?.filename?.split('.').pop() || '').toLowerCase()
    const ext = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extFromName)
      ? extFromName
      : extFromMime

    const mediaRelTarget = `media/s140_week_${idx + 1}.${ext}`
    zip.file(`word/${mediaRelTarget}`, bytes)
    extensionesUsadas.add(ext)

    const rId = `rId${nextId++}`
    imageRelsMap.set(idx, rId)
    nuevasRelaciones.push(
      `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${mediaRelTarget}"/>`
    )
  })

  if (nuevasRelaciones.length > 0) {
    relsXml = relsXml.replace('</Relationships>', `${nuevasRelaciones.join('')}</Relationships>`)
    zip.file(relsPath, relsXml)
    registrarTiposContenidoImagen(zip, extensionesUsadas)
  }

  return imageRelsMap
}

/**
 * Inyecta el XML generado dentro del archivo base ZIP (`S-140_plantilla.docx`),
 * conservando márgenes Letter, estilos, encabezados/pies institucionales y fuentes.
 */
export function crearDocxNativo({
  PizZip,
  templateArrayBuffer,
  congregacion,
  semanas,
  config = null,
  plantilla = null,
}) {
  const zip = new PizZip(templateArrayBuffer)
  const origXml = zip.file('word/document.xml')?.asText()

  if (!origXml) {
    throw new Error('El archivo de plantilla no contiene word/document.xml válido')
  }

  const bodyStartIdx = origXml.indexOf('<w:body>')
  if (bodyStartIdx === -1) {
    throw new Error('Estructura de documento Word inválida (sin <w:body>)')
  }

  const tpl = normalizarPlantillaS140(plantilla || config?.s140Plantilla)
  const imageRelsMap = insertarImagenesEnZip(zip, semanas, tpl)

  // Ocultar código de pie oficial S-140-S si el usuario lo desactivó
  if (!tpl.mostrarPieOficial) {
    ;['word/footer1.xml', 'word/footer2.xml', 'word/footer3.xml'].forEach(fPath => {
      const f = zip.file(fPath)
      if (f) {
        const cleaned = f.asText().replace(/<w:t\b[^>]*>[^<]*<\/w:t>/g, '<w:t></w:t>')
        zip.file(fPath, cleaned)
      }
    })
  }

  const prefix = origXml.slice(0, bodyStartIdx + '<w:body>'.length)
  const sectPrMatch = origXml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/)
  const sectPr = sectPrMatch ? sectPrMatch[0] : ''

  const cuerpoDinamicoXml = generarDocumentoXml(semanas, congregacion, config, tpl, {
    imageRelsMap,
  })
  const nuevoDocumentXml = `${prefix}${cuerpoDinamicoXml}${sectPr}</w:body></w:document>`

  zip.file('word/document.xml', nuevoDocumentXml)
  return zip
}
