// src/lib/generadorS140Xml.test.js — Pruebas unitarias para el generador S-140 nativo y fallback
import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import {
  xmlEscape,
  formatearFechaReunionMartes,
  formatearCapituloBiblico,
  formatearEncabezadoFechaS140,
  generarFilasSemanaXml,
  generarDocumentoXml,
  crearDocxNativo,
  resolverEscalaXml,
} from './generadorS140Xml'

describe('generadorS140Xml — Escapado y formato de texto', () => {
  it('xmlEscape maneja valores nulos, vacíos y caracteres especiales XML', () => {
    expect(xmlEscape(null)).toBe('')
    expect(xmlEscape(undefined)).toBe('')
    expect(xmlEscape('Texto regular')).toBe('Texto regular')
    expect(xmlEscape('Tomás & Pedro <1> "comillas"')).toBe(
      'Tomás &amp; Pedro &lt;1&gt; &quot;comillas&quot;'
    )
    expect(xmlEscape('A & B < C > D "E" \'F\'')).toBe('A &amp; B &lt; C &gt; D &quot;E&quot; &apos;F&apos;')
  })

  it('formatearFechaReunionMartes calcula el martes y el mes', () => {
    expect(formatearFechaReunionMartes('2026-11-02')).toBe('3 de Noviembre')
    expect(formatearFechaReunionMartes('2026-11-02', '2026-11-05')).toBe('5 de Noviembre')
  })

  it('formatearCapituloBiblico normaliza mayúsculas preservando conectores', () => {
    expect(formatearCapituloBiblico('JEREMÍAS 49, 50')).toBe('Jeremías 49, 50')
    expect(formatearCapituloBiblico('1 CRÓNICAS 1-3')).toBe('1 Crónicas 1-3')
  })

  it('formatearEncabezadoFechaS140 combina fecha y capítulos con sangría NBSP', () => {
    const res = formatearEncabezadoFechaS140('2026-11-02', 'JEREMÍAS 49, 50')
    expect(res).toContain('3 de Noviembre')
    expect(res).toContain('Jeremías 49, 50')
    expect(res).toContain('\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0')
  })
})

describe('generadorS140Xml — Generación de filas por semana', () => {
  const semanaBase = {
    fecha_inicio: '2026-11-02',
    fecha_fin: '2026-11-08',
    capitulo_biblico: 'JEREMÍAS 49, 50',
    presidente: 'Juan Pérez González',
    can_ap: '145',
    oracion_ap: 'Juan Pérez González',
    tb_titulo: 'La justicia divina',
    tb_cond: 'Pedro López Méndez',
    pe_cond: 'Carlos Ruiz Díaz',
    lb_est: 'Mario García Luna',
    smt: [
      { titulo: 'Empecemos conversaciones', est: 'Ana Torres', ayu: 'María Soto', duracion_min: 3 },
      { titulo: 'Hagamos revisitas', est: 'Lucía Vega', ayu: 'Rosa Díaz', duracion_min: 4 },
      { titulo: 'Expliquemos nuestras creencias', est: 'Sofia Luna', ayu: '', duracion_min: 5 },
    ],
    can_vc: '100',
    vc: [
      { titulo: 'Cómo aplicar los principios', cond: 'Roberto Mora', duracion_min: 15 },
    ],
    ebc_cond: 'Andrés Vega Cruz',
    ebc_lect: 'Tomás Ríos Ramos',
    can_ci: '60',
    oracion_ci: 'Felipe Castro Morales',
  }

  it('genera numeración continua sin huecos y omite partes inexistentes', () => {
    const xml = generarFilasSemanaXml(semanaBase, '19:00')

    // 3 partes en SMT numeradas 4, 5, 6
    expect(xml).toContain('4. Empecemos conversaciones')
    expect(xml).toContain('5. Hagamos revisitas')
    expect(xml).toContain('6. Expliquemos nuestras creencias')

    // 1 parte en VC numerada 7
    expect(xml).toContain('7. Cómo aplicar los principios')

    // EBC numerado correlativamente como 8 (no 10 como la plantilla fija)
    expect(xml).toContain('8. Estudio bíblico de la congregación')
    expect(xml).not.toContain('9. ')
    expect(xml).not.toContain('10. ')

    // Single participant en SMT (Sofia Luna sin ayudante) usa 'Estudiante:'
    expect(xml).toContain('Estudiante:')
    expect(xml).toContain('Sofia Luna')
    expect(xml).not.toContain('Sofia Luna / ')
  })

  it('adapta la semana de Visita del Superintendente de Circuito', () => {
    const semanaSC = {
      ...semanaBase,
      esVisitaSC: true,
      ebc_cond: 'Superintendente de Circuito',
      ebc_lect: '',
    }
    const xml = generarFilasSemanaXml(semanaSC, '19:00')

    expect(xml).toContain('Discurso de servicio')
    expect(xml).toContain('Discursante:')
    expect(xml).toContain('Superintendente C.')
    expect(xml).not.toContain('Estudio bíblico de la congregación')
  })

  it('genera tarjeta de aviso en caso de Asamblea o Reunión Cancelada', () => {
    const semanaAsamblea = {
      ...semanaBase,
      esAsamblea: true,
      tb_titulo: 'ASAMBLEA DE CIRCUITO',
      evento: { descripcion: 'Asamblea en el Salón de Asambleas' },
    }
    const xml = generarFilasSemanaXml(semanaAsamblea, '19:00')

    expect(xml).toContain('ASAMBLEA DE CIRCUITO')
    expect(xml).toContain('EVENTO ESPECIAL')
    expect(xml).toContain('Asamblea en el Salón de Asambleas')
    // No debe contener partes regulares
    expect(xml).not.toContain('TESOROS DE LA BIBLIA')
    expect(xml).not.toContain('SEAMOS MEJORES MAESTROS')
  })
})

describe('generadorS140Xml — Paginación y ensamblado de documento', () => {
  const semanaMock = {
    fecha_inicio: '2026-11-02',
    fecha_fin: '2026-11-08',
    capitulo_biblico: 'JEREMÍAS 49, 50',
    presidente: 'Juan Pérez',
    can_ap: '145',
    oracion_ap: 'Juan Pérez',
    tb_titulo: 'Tema TB',
    tb_cond: 'Pedro López',
    pe_cond: 'Carlos Ruiz',
    lb_est: 'Mario García',
    smt: [{ titulo: 'Conversaciones', est: 'Ana Torres', ayu: 'María Soto', duracion_min: 4 }],
    can_vc: '100',
    vc: [{ titulo: 'Sección VC', cond: 'Roberto Mora', duracion_min: 15 }],
    ebc_cond: 'Andrés Vega',
    ebc_lect: 'Tomás Ríos',
    can_ci: '60',
    oracion_ci: 'Felipe Castro',
  }

  it('organiza 4 semanas en exactamente 2 páginas con 1 salto de página', () => {
    const semanas = [
      { ...semanaMock, fecha_inicio: '2026-11-02' },
      { ...semanaMock, fecha_inicio: '2026-11-09' },
      { ...semanaMock, fecha_inicio: '2026-11-16' },
      { ...semanaMock, fecha_inicio: '2026-11-23' },
    ]

    const xml = generarDocumentoXml(semanas, 'Congregación El Recreo', '19:00')
    const tablas = xml.match(/<w:tbl\b/g) || []
    const saltos = xml.match(/<w:pageBreakBefore\/>/g) || []

    expect(tablas.length).toBe(2)
    expect(saltos.length).toBe(1)
  })

  it('organiza 5 semanas en exactamente 3 páginas con 2 saltos de página', () => {
    const semanas = [
      { ...semanaMock, fecha_inicio: '2026-11-02' },
      { ...semanaMock, fecha_inicio: '2026-11-09' },
      { ...semanaMock, fecha_inicio: '2026-11-16' },
      { ...semanaMock, fecha_inicio: '2026-11-23' },
      { ...semanaMock, fecha_inicio: '2026-11-30' },
    ]

    const xml = generarDocumentoXml(semanas, 'Congregación El Recreo', '19:00')
    const tablas = xml.match(/<w:tbl\b/g) || []
    const saltos = xml.match(/<w:pageBreakBefore\/>/g) || []

    expect(tablas.length).toBe(3)
    expect(saltos.length).toBe(2)
  })

  it('crearDocxNativo inyecta el XML dinámico en la plantilla base sin errores', () => {
    const rutaPlantilla = path.resolve(__dirname, '../../public/S-140_plantilla.docx')
    const buffer = fs.readFileSync(rutaPlantilla)

    const zip = crearDocxNativo({
      PizZip,
      templateArrayBuffer: buffer,
      congregacion: 'Congregación El Recreo',
      semanas: [semanaMock, { ...semanaMock, fecha_inicio: '2026-11-09' }],
      config: '19:00',
    })

    const docXml = zip.file('word/document.xml').asText()
    expect(docXml).toContain('Congregación El Recreo')
    expect(docXml).toContain('Programa para la reunión de entre semana')
    expect(docXml).toContain('Times New Roman')
    expect(docXml).toContain('cantSplit')
  })
})

describe('generarS140 — buildDatosDesdeSupabase', () => {
  it('ejecuta buildDatosDesdeSupabase correctamente usando formatearCapituloBiblico', async () => {
    const { buildDatosDesdeSupabase } = await import('./generarS140.js')
    const semanasSupabase = [
      {
        id: 'sem-1',
        fecha_inicio: '2026-11-02',
        fecha_fin: '2026-11-08',
        capitulo_biblico: 'JEREMÍAS 49, 50',
      },
    ]
    const partesSupabase = [
      { id: 'part-1', semana_id: 'sem-1', tipo_asignacion: 'TB', titulo: 'Tema Tesoros' },
    ]
    const asignacionesSupabase = [
      { id: 'asig-1', parte_id: 'part-1', clave: 'P1', rol: 'principal' },
    ]
    const personas = [{ clave: 'P1', nombre: 'Juan Pérez' }]

    const res = buildDatosDesdeSupabase(semanasSupabase, partesSupabase, asignacionesSupabase, personas)
    expect(res).toHaveLength(1)
    expect(res[0].capitulo_biblico).toBe('Jeremías 49, 50')
    expect(res[0].fecha_reunion).toBe('3 de Noviembre')
    expect(res[0].tb_cond).toBe('Juan Pérez')
  })
})

describe('generadorS140Xml — Personalización de plantilla (colores, densidad e imágenes)', () => {
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

  const semanaEnriquecida = {
    fecha_inicio: '2026-11-02',
    fecha_fin: '2026-11-08',
    capitulo_biblico: 'JEREMÍAS 49, 50',
    presidente: 'Juan Pérez González',
    can_ap: '145',
    oracion_ap: 'Juan Pérez González',
    tb_titulo: 'La justicia divina',
    tb_cond: 'Pedro López Méndez',
    tb_ref: 'w24.03 pág. 12',
    tb_desc: 'Párrafo completo 1.\nPárrafo completo 2.',
    pe_cond: 'Carlos Ruiz Díaz',
    pe_ref: 'Jer 49:10 (it-1 450)',
    lb_est: 'Mario García Luna',
    lb_ref: 'Jer 49:1-15 (th lección 10)',
    smt: [
      {
        titulo: 'Empecemos conversaciones',
        est: 'Ana Torres',
        ayu: 'María Soto',
        duracion_min: 3,
        referencia: 'DE CASA EN CASA (lmd lección 2)',
        descripcion: 'DE CASA EN CASA. Saludo breve.\nDejar pregunta pendiente.',
      },
    ],
    can_vc: '100',
    vc: [
      {
        titulo: 'Cómo aplicar los principios',
        cond: 'Roberto Mora',
        duracion_min: 15,
        referencia: 'Análisis con el auditorio.',
        descripcion: 'Análisis con el auditorio.\nVer video de la asamblea.',
      },
    ],
    ebc_cond: 'Andrés Vega Cruz',
    ebc_lect: 'Tomás Ríos Ramos',
    ebc_ref: 'lff lección 45',
    can_ci: '60',
    oracion_ci: 'Felipe Castro Morales',
    imagen: {
      filename: 'sem1.png',
      mimeType: 'image/png',
      base64: pngBase64,
      dataUrl: `data:image/png;base64,${pngBase64}`,
      caption: 'Ilustración de prueba',
      width: 600,
      height: 300,
    },
  }

  it('aplica los colores de la paleta clásica (#5C5D5F, #C18626, #942926) en cabeceras y viñetas', () => {
    const xml = generarFilasSemanaXml(semanaEnriquecida, '19:00', {
      paletaId: 'clasico',
    })

    expect(xml).toContain('w:fill="5C5D5F"')
    expect(xml).toContain('w:fill="C18626"')
    expect(xml).toContain('w:fill="942926"')
    expect(xml).not.toContain('w:fill="3A7E89"')
    expect(xml).not.toContain('w:fill="D58E00"')
    expect(xml).not.toContain('w:fill="BE2D11"')
  })

  it('incluye referencias en densidad media y descripción completa con 1 sem/pág en densidad densa', () => {
    const xmlMedia = generarFilasSemanaXml(semanaEnriquecida, '19:00', {
      densidad: 'media',
    })
    expect(xmlMedia).toContain('w24.03 pág. 12')
    expect(xmlMedia).toContain('DE CASA EN CASA (lmd lección 2)')
    expect(xmlMedia).not.toContain('Párrafo completo 2.')

    const docDenso = generarDocumentoXml(
      [semanaEnriquecida, { ...semanaEnriquecida, fecha_inicio: '2026-11-09' }],
      'Congregación El Recreo',
      '19:00',
      { densidad: 'densa' }
    )
    expect(docDenso).toContain('Párrafo completo 1.')
    expect(docDenso).toContain('Párrafo completo 2.')
    expect(docDenso).toContain('Dejar pregunta pendiente.')
    const saltos = docDenso.match(/<w:pageBreakBefore\/>/g) || []
    expect(saltos.length).toBe(1) // 2 semanas = 2 páginas = 1 salto
  })

  it('incrusta imágenes EPUB en word/media/, rels, Content_Types y <w:drawing> dentro del .docx nativo', () => {
    const rutaPlantilla = path.resolve(__dirname, '../../public/S-140_plantilla.docx')
    const buffer = fs.readFileSync(rutaPlantilla)

    const zip = crearDocxNativo({
      PizZip,
      templateArrayBuffer: buffer,
      congregacion: 'Congregación El Recreo',
      semanas: [semanaEnriquecida],
      config: '19:00',
      plantilla: {
        paletaId: 'clasico',
        mostrarImagenesEpub: true,
        estiloImagenEpub: 'banner',
        densidad: 'media',
        mostrarPieOficial: false,
      },
    })

    const docXml = zip.file('word/document.xml').asText()
    const relsXml = zip.file('word/_rels/document.xml.rels').asText()
    const ctXml = zip.file('[Content_Types].xml').asText()
    const mediaFile = zip.file('word/media/s140_week_1.png')

    expect(mediaFile).toBeTruthy()
    expect(ctXml).toContain('Extension="png"')
    expect(relsXml).toContain('Target="media/s140_week_1.png"')
    expect(docXml).toContain('<w:drawing>')
    expect(docXml).toContain('Ilustración de prueba')
    expect(docXml).toContain('w:fill="5C5D5F"')
    expect(zip.file('word/footer1.xml').asText()).not.toContain('S-140')
  })

  it('incrusta ilustración, tema, hora e indicaciones de Asamblea de Circuito en el .docx nativo por defecto', () => {
    const rutaPlantilla = path.resolve(__dirname, '../../public/S-140_plantilla.docx')
    const buffer = fs.readFileSync(rutaPlantilla)

    const semanaAsambleaEnriquecida = {
      fecha_inicio: '2026-11-09',
      fecha_fin: '2026-11-15',
      capitulo_biblico: 'JEREMÍAS 51',
      esAsamblea: true,
      tb_titulo: 'ASAMBLEA DE CIRCUITO: HAZ DE JEHOVÁ TU MAYOR ALEGRÍA',
      asamblea: {
        tipo_evento: 'asamblea_circuito',
        esCircuito: true,
        esRegional: false,
        subtipo: 'con_sucursal',
        subtipo_label: 'Con Representante de la Sucursal',
        anio_servicio: '2026-2027',
        tema: 'Haz de Jehová tu mayor alegría',
        texto_biblico: 'Salmo 37:4',
        fecha_legible: 'domingo, 15 de noviembre de 2026',
        hora_inicio: '09:40',
        hora_inicio_12: '9:40 a. m.',
        descripcion: 'Salón de Asambleas Norte',
        tienePrograma: true,
        indicaciones_busqueda: {
          jwLibrary:
            'Biblioteca → Programas → “Programa de la asamblea de circuito con representante de la sucursal 2026-2027”',
          jwOrg: 'jw.org → Biblioteca → Programas',
          urlCorta: 'jw.org/es/biblioteca/programas',
        },
        imagen: {
          filename: 'ca-brpgm27_banner.png',
          mimeType: 'image/png',
          base64: pngBase64,
          dataUrl: `data:image/png;base64,${pngBase64}`,
          width: 1200,
          height: 600,
        },
      },
    }

    const zipConImg = crearDocxNativo({
      PizZip,
      templateArrayBuffer: buffer,
      congregacion: 'Congregación El Recreo',
      semanas: [semanaAsambleaEnriquecida],
      config: '19:00',
    })

    const docXml = zipConImg.file('word/document.xml').asText()
    expect(zipConImg.file('word/media/s140_week_1.png')).toBeTruthy()
    expect(docXml).toContain('<w:drawing>')
    expect(docXml).toContain('CON REPRESENTANTE DE LA SUCURSAL')
    expect(docXml).toContain('Haz de Jehová tu mayor alegría')
    expect(docXml).toContain('Salmo 37:4')
    expect(docXml).toContain('Inicio: 9:40 a. m.')
    expect(docXml).toContain('CÓMO ENCONTRAR EL PROGRAMA')
    expect(docXml).toContain('JW Library:')
    expect(docXml).toContain('jw.org/es/biblioteca/programas')

    // Cuando mostrarImagenAsamblea = false, no se incrusta la imagen pero sí todo el texto
    const zipSinImg = crearDocxNativo({
      PizZip,
      templateArrayBuffer: buffer,
      congregacion: 'Congregación El Recreo',
      semanas: [semanaAsambleaEnriquecida],
      config: '19:00',
      plantilla: { mostrarImagenAsamblea: false },
    })
    expect(zipSinImg.file('word/media/s140_week_1.png')).toBeFalsy()
    expect(zipSinImg.file('word/document.xml').asText()).not.toContain('<w:drawing>')
    expect(zipSinImg.file('word/document.xml').asText()).toContain('Haz de Jehová tu mayor alegría')
  })

  it('genera bloque XML para Asamblea Regional con lugar y Conmemoración con lugar en .docx', () => {
    const rutaPlantilla = path.resolve(__dirname, '../../public/S-140_plantilla.docx')
    const buffer = fs.readFileSync(rutaPlantilla)

    const semanaAR = {
      fecha_inicio: '2026-07-13',
      fecha_fin: '2026-07-19',
      capitulo_biblico: 'ISAÍAS 1-3',
      esAsamblea: true,
      asamblea: {
        tipo_evento: 'asamblea_regional',
        esRegional: true,
        anio_servicio: '2026',
        tema: 'Felices para siempre',
        fecha_legible: '17 Jul 2026 – 19 Jul 2026',
        hora_inicio: '09:20',
        hora_inicio_12: '9:20 a. m.',
        lugar: 'Estadio Metropolitano',
        tienePrograma: true,
        indicaciones_busqueda: {
          jwLibrary: 'Biblioteca → Programas → “Programa de la asamblea regional 2026”',
          jwOrg: 'jw.org → Biblioteca → Programas',
          urlCorta: 'jw.org/es/biblioteca/programas',
        },
      },
    }

    const semanaConm = {
      fecha_inicio: '2026-03-30',
      fecha_fin: '2026-04-05',
      capitulo_biblico: 'ISAÍAS 53',
      esConmemoracion: true,
      conmemoracion: {
        titulo_evento: 'Conmemoración de la muerte de Cristo',
        fecha_legible: '2 Abr 2026',
        hora_inicio: '19:30',
        hora_inicio_12: '7:30 p. m.',
        lugar: 'Salón del Reino El Recreo',
      },
    }

    const zip = crearDocxNativo({
      PizZip,
      templateArrayBuffer: buffer,
      congregacion: 'Congregación El Recreo',
      semanas: [semanaAR, semanaConm],
      config: '19:00',
    })

    const docXml = zip.file('word/document.xml').asText()
    expect(docXml).toContain('ASAMBLEA REGIONAL')
    expect(docXml).toContain('Felices para siempre')
    expect(docXml).toContain('Estadio Metropolitano')
    expect(docXml).toContain('CONMEMORACIÓN')
    expect(docXml).toContain('Conmemoración de la muerte de Cristo')
    expect(docXml).toContain('Salón del Reino El Recreo')
  })

  it('escala fuente y espaciado en Word XML para 1 semana/página y separa ampliamente 2 semanas/página', () => {
    const esc1 = resolverEscalaXml({ porPagina: 1, densidad: 'baja', tieneImagen: false })
    const esc2 = resolverEscalaXml({ porPagina: 2, densidad: 'baja', tieneImagen: false })

    expect(Number(esc1.szBody)).toBeGreaterThan(Number(esc2.szBody))
    expect(Number(esc1.szFecha)).toBeGreaterThan(Number(esc2.szFecha))
    expect(esc1.trHeight).toBeGreaterThan(esc2.trHeight)
    expect(esc2.sepBetweenWeeks).toBeGreaterThanOrEqual(720)

    const xmlUna = generarDocumentoXml(
      [semanaEnriquecida],
      'Congregación El Recreo',
      '19:00',
      { semanasPorPagina: 1, densidad: 'baja' }
    )
    expect(xmlUna).toContain(`w:sz w:val="${esc1.szBody}"`)
    expect(xmlUna).toContain(`w:trHeight w:val="${esc1.trHeight}"`)

    const xmlDos = generarDocumentoXml(
      [semanaEnriquecida, { ...semanaEnriquecida, fecha_inicio: '2026-11-09' }],
      'Congregación El Recreo',
      '19:00',
      { semanasPorPagina: 2, densidad: 'baja' }
    )
    expect(xmlDos).toContain(`w:trHeight w:hRule="exact" w:val="${esc2.sepBetweenWeeks}"`)
  })
})
