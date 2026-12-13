import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import S140Vista from './S140Vista'
import { resolverEscalaS140 } from '../lib/s140PlantillaConfig'

const pngDataUrl =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

const semanasBase = [
  {
    id: 'sem-1',
    fecha_inicio: '2026-11-02',
    fecha_fin: '2026-11-08',
    capitulo_biblico: 'JEREMÍAS 49, 50',
    presidente: 'Juan Pérez González',
    can_ap: '145',
    oracion_ap: 'Juan Pérez González',
    tb_titulo: 'La justicia divina',
    tb_cond: 'Pedro López Méndez',
    tb_ref: 'Referencia TB corta',
    tb_desc: 'Descripción completa TB línea 1\nDescripción completa TB línea 2',
    pe_cond: 'Carlos Ruiz Díaz',
    lb_est: 'Mario García Luna',
    smt: [
      {
        titulo: 'Empecemos conversaciones',
        est: 'Ana Torres',
        ayu: 'María Soto',
        duracion_min: 3,
        referencia: 'DE CASA EN CASA (lmd lección 2)',
        descripcion: 'Interacción completa línea 1\nInteracción completa línea 2',
      },
    ],
    can_vc: '100',
    vc: [
      {
        titulo: 'Cómo aplicar los principios',
        cond: 'Roberto Mora',
        duracion_min: 15,
      },
    ],
    ebc_cond: 'Andrés Vega Cruz',
    ebc_lect: 'Tomás Ríos Ramos',
    can_ci: '60',
    oracion_ci: 'Felipe Castro Morales',
    imagen: {
      dataUrl: pngDataUrl,
      caption: 'Ilustración de prueba semanal',
      alt: 'Alt imagen',
    },
  },
  {
    id: 'sem-2',
    fecha_inicio: '2026-11-09',
    fecha_fin: '2026-11-15',
    capitulo_biblico: 'JEREMÍAS 51',
    presidente: 'Carlos Ruiz',
    can_ap: '10',
    oracion_ap: 'Carlos Ruiz',
    tb_titulo: 'Tema semana 2',
    tb_cond: 'Pedro López',
    pe_cond: 'Roberto Mora',
    lb_est: 'Mario García',
    smt: [],
    can_vc: '20',
    vc: [],
    ebc_cond: 'Andrés Vega',
    ebc_lect: 'Tomás Ríos',
    can_ci: '30',
    oracion_ci: 'Felipe Castro',
  },
]

describe('S140Vista — Opciones de plantilla', () => {
  it('renderiza paleta clásica (#5C5D5F, #C18626, #942926) sin errores y con densidad Baja por defecto', () => {
    const html = renderToString(
      <S140Vista
        semanas={semanasBase}
        nombreCongregacion="Congregación Prueba"
        plantilla={{ paletaId: 'clasico', densidad: 'baja' }}
      />
    )

    expect(html).toContain('#5C5D5F')
    expect(html).toContain('#C18626')
    expect(html).toContain('#942926')
    expect(html).toContain('S-140-S 11/23')
    expect(html).not.toContain('Referencia TB corta')
    expect(html).not.toContain('Ilustración de prueba semanal')
  })

  it('muestra referencias en densidad Media e indicaciones completas + imagen en densidad Densa', () => {
    const htmlMedia = renderToString(
      <S140Vista
        semanas={semanasBase}
        nombreCongregacion="Congregación Prueba"
        plantilla={{ densidad: 'media', mostrarImagenesEpub: true, estiloImagenEpub: 'lateral' }}
      />
    )
    expect(htmlMedia).toContain('Referencia TB corta')
    expect(htmlMedia).toContain('DE CASA EN CASA (lmd lección 2)')
    expect(htmlMedia).toContain('Ilustración de prueba semanal')
    expect(htmlMedia).not.toContain('Descripción completa TB línea 2')

    const htmlDensa = renderToString(
      <S140Vista
        semanas={semanasBase}
        nombreCongregacion="Congregación Prueba"
        plantilla={{
          densidad: 'densa',
          mostrarImagenesEpub: true,
          estiloImagenEpub: 'banner',
          mostrarHorarios: false,
          mostrarDuraciones: false,
          mostrarPieOficial: false,
          abreviarNombres: false,
        }}
      />
    )
    expect(htmlDensa).toContain('Descripción completa TB línea 1')
    expect(htmlDensa).toContain('Descripción completa TB línea 2')
    expect(htmlDensa).toContain('Interacción completa línea 2')
    expect(htmlDensa).toContain('Juan Pérez González')
    expect(htmlDensa).not.toContain('(10 mins.)')
    expect(htmlDensa).not.toContain('S-140-S 11/23')
    expect(htmlDensa).toContain('s140-separador-pagina')
  })

  it('renderiza semana de Asamblea de Circuito enriquecida con ilustración por defecto e indicaciones JW Library / JW.org', () => {
    const semanaAC = {
      id: 'sem-ac',
      fecha_inicio: '2026-11-09',
      fecha_fin: '2026-11-15',
      capitulo_biblico: 'JEREMÍAS 51',
      esAsamblea: true,
      tb_titulo: 'ASAMBLEA DE CIRCUITO: EL QUE CONFÍA EN JEHOVÁ ES FELIZ',
      asamblea: {
        tipo_evento: 'asamblea_circuito',
        esCircuito: true,
        esRegional: false,
        subtipo: 'con_sc',
        subtipo_label: 'Con el Superintendente de Circuito',
        anio_servicio: '2026-2027',
        tema: 'El que confía en Jehová es feliz',
        texto_biblico: 'Proverbios 16:20',
        fecha_legible: 'sábado, 14 de noviembre de 2026',
        hora_inicio: '09:40',
        hora_inicio_12: '9:40 a. m.',
        descripcion: 'Salón de Asambleas Central',
        imagen: { dataUrl: pngDataUrl },
        tienePrograma: true,
        indicaciones_busqueda: {
          jwLibrary: 'Biblioteca → Programas → “Programa de la asamblea de circuito 2026-2027”',
          jwOrg: 'jw.org → Biblioteca → Programas',
          urlCorta: 'jw.org/es/biblioteca/programas',
        },
      },
    }

    // Por defecto mostrarImagenAsamblea = true
    const htmlConImg = renderToString(
      <S140Vista semanas={[semanaAC]} nombreCongregacion="Congregación Prueba" />
    )
    expect(htmlConImg).toContain('CON EL SUPERINTENDENTE DE CIRCUITO')
    expect(htmlConImg).toContain('El que confía en Jehová es feliz')
    expect(htmlConImg).toContain('Proverbios 16:20')
    expect(htmlConImg).toContain('Inicio: 9:40 a. m.')
    expect(htmlConImg).toContain('Salón de Asambleas Central')
    expect(htmlConImg).toContain('Cómo encontrar el programa')
    expect(htmlConImg).toContain('JW Library:')
    expect(htmlConImg).toContain('jw.org/es/biblioteca/programas')
    expect(htmlConImg).toContain('<img ')

    // Respetar el interruptor mostrarImagenAsamblea = false
    const htmlSinImg = renderToString(
      <S140Vista
        semanas={[semanaAC]}
        nombreCongregacion="Congregación Prueba"
        plantilla={{ mostrarImagenAsamblea: false }}
      />
    )
    expect(htmlSinImg).toContain('El que confía en Jehová es feliz')
    expect(htmlSinImg).not.toContain('<img ')
  })

  it('renderiza Asamblea Regional con lugar y tarjeta de Conmemoración con lugar', () => {
    const semanaAR = {
      id: 'sem-ar',
      fecha_inicio: '2026-07-13',
      fecha_fin: '2026-07-19',
      capitulo_biblico: 'ISAÍAS 1-3',
      esAsamblea: true,
      asamblea: {
        tipo_evento: 'asamblea_regional',
        esCircuito: false,
        esRegional: true,
        anio_servicio: '2026',
        tema: 'Felices para siempre',
        fecha_legible: '17 Jul 2026 – 19 Jul 2026',
        hora_inicio: '09:20',
        hora_inicio_12: '9:20 a. m.',
        lugar: 'Centro de Convenciones Norte',
        imagen: { dataUrl: pngDataUrl },
        tienePrograma: true,
        indicaciones_busqueda: {
          jwLibrary: 'Biblioteca → Programas → “Programa de la asamblea regional 2026”',
          jwOrg: 'jw.org → Biblioteca → Programas',
          urlCorta: 'jw.org/es/biblioteca/programas',
        },
      },
    }

    const semanaConm = {
      id: 'sem-conm',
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
        descripcion: 'Traer invitación',
      },
    }

    const html = renderToString(
      <S140Vista semanas={[semanaAR, semanaConm]} nombreCongregacion="Congregación Prueba" />
    )
    expect(html).toContain('ASAMBLEA REGIONAL')
    expect(html).toContain('Felices para siempre')
    expect(html).toContain('Centro de Convenciones Norte')
    expect(html).toContain('CONMEMORACIÓN')
    expect(html).toContain('Conmemoración de la muerte de Cristo')
    expect(html).toContain('Salón del Reino El Recreo')
    expect(html).toContain('Hora: 7:30 p. m.')
  })

  it('en 1 semana/página agranda la fuente y distribuye el espaciado; en 2 semanas/página amplía la separación entre semanas', () => {
    const escala1 = resolverEscalaS140({ porPagina: 1, densidad: 'baja', tieneImagen: false })
    const escala2 = resolverEscalaS140({ porPagina: 2, densidad: 'baja', tieneImagen: false })

    expect(escala1.modo).toBe('1-baja')
    expect(escala1.tituloText).toContain('text-[15px]')
    expect(escala1.fechaText).toContain('text-[16px]')
    expect(escala1.rowPad).toContain('py-[7.5px]')
    expect(escala1.sepHeight).toContain('h-[22px]')

    expect(escala2.modo).toBe('2-estandar')
    expect(escala2.fechaRowPad).toContain('pb-[6px]')

    const htmlUna = renderToString(
      <S140Vista
        semanas={[semanasBase[0]]}
        nombreCongregacion="Congregación Prueba"
        plantilla={{ semanasPorPagina: 1, densidad: 'baja' }}
      />
    )
    expect(htmlUna).toContain('data-por-pagina="1"')
    expect(htmlUna).toContain('data-s140-escala="1-baja"')
    expect(htmlUna).toContain('text-[15px]')
    expect(htmlUna).toContain('text-[16px]')

    const htmlDos = renderToString(
      <S140Vista
        semanas={semanasBase}
        nombreCongregacion="Congregación Prueba"
        plantilla={{ semanasPorPagina: 2, densidad: 'baja' }}
      />
    )
    expect(htmlDos).toContain('data-por-pagina="2"')
    expect(htmlDos).toContain('data-s140-escala="2-estandar"')
    expect(htmlDos).toContain('gap-8')
    expect(htmlDos).toContain('pt-4')
  })
})
