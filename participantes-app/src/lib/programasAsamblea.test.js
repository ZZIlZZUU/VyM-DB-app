import { describe, it, expect } from 'vitest'
import {
  calcularAnioServicio,
  calcularAnioCalendario,
  construirPubCodeAsamblea,
  formatearHoraAsamblea12,
  construirIndicacionesBusqueda,
  normalizarSnapshotPrograma,
  resolverDatosAsambleaEvento,
  resolverDatosConmemoracionEvento,
} from './programasAsamblea'
import { getImpactoEventoSemana } from './fechas'

describe('programasAsamblea — cálculo de año de servicio y pub_code', () => {
  it('calcula correctamente el límite septiembre–agosto del año de servicio JW', () => {
    expect(calcularAnioServicio('2026-08-31')).toEqual({
      anioInicio: 2025,
      anioFin: 2026,
      anioServicio: '2025-2026',
      sufijo: '26',
    })

    expect(calcularAnioServicio('2026-09-01')).toEqual({
      anioInicio: 2026,
      anioFin: 2027,
      anioServicio: '2026-2027',
      sufijo: '27',
    })

    expect(calcularAnioServicio('2026-12-11')).toEqual({
      anioInicio: 2026,
      anioFin: 2027,
      anioServicio: '2026-2027',
      sufijo: '27',
    })

    expect(calcularAnioServicio('2027-03-14')).toEqual({
      anioInicio: 2026,
      anioFin: 2027,
      anioServicio: '2026-2027',
      sufijo: '27',
    })
  })

  it('genera pub_code correcto para AC con SC, AC con Representante de Sucursal y Regional', () => {
    expect(construirPubCodeAsamblea('asamblea_circuito', 'con_sc', '2026-11-14')).toBe('ca-copgm27')
    expect(construirPubCodeAsamblea('asamblea_circuito', 'con_sucursal', '2026-11-14')).toBe(
      'ca-brpgm27'
    )
    expect(construirPubCodeAsamblea('asamblea_circuito', 'con_sc', '2026-05-10')).toBe('ca-copgm26')
    expect(construirPubCodeAsamblea('asamblea_circuito', 'con_sucursal', '2026-05-10')).toBe(
      'ca-brpgm26'
    )
    expect(construirPubCodeAsamblea('asamblea_circuito', null, '2026-11-14')).toBeNull()
    // Asamblea Regional usa año calendario (2026-11-14 → co-pgm26, 2027-07-16 → co-pgm27)
    expect(calcularAnioCalendario('2026-11-14').anioTexto).toBe('2026')
    expect(construirPubCodeAsamblea('asamblea_regional', null, '2026-11-14')).toBe('co-pgm26')
    expect(construirPubCodeAsamblea('asamblea_regional', null, '2027-07-16')).toBe('co-pgm27')
  })

  it('formatea horas 24h a 12h en español', () => {
    expect(formatearHoraAsamblea12('09:40')).toBe('9:40 a. m.')
    expect(formatearHoraAsamblea12('09:30:00')).toBe('9:30 a. m.')
    expect(formatearHoraAsamblea12('13:20')).toBe('1:20 p. m.')
    expect(formatearHoraAsamblea12('12:00')).toBe('12:00 p. m.')
    expect(formatearHoraAsamblea12('')).toBe('')
  })
})

describe('programasAsamblea — indicaciones y resolución de eventos', () => {
  it('construye indicaciones claras para JW Library y JW.org', () => {
    const ind = construirIndicacionesBusqueda({
      titulo_publicacion:
        'Programa de la asamblea de circuito con el superintendente de circuito 2026-2027',
      anio_servicio: '2026-2027',
      subtipo: 'con_sc',
    })

    expect(ind.jwLibrary).toContain('Biblioteca → Programas')
    expect(ind.jwLibrary).toContain('superintendente de circuito 2026-2027')
    expect(ind.jwOrg).toContain('jw.org → Biblioteca → Programas')
    expect(ind.urlCorta).toBe('jw.org/es/biblioteca/programas')
  })

  it('resuelve un evento de Asamblea de Circuito enriquecido con datos_programa y hora personalizada', () => {
    const snapshot = normalizarSnapshotPrograma({
      pub_code: 'ca-copgm27',
      tipo_asamblea: 'asamblea_circuito',
      subtipo: 'con_sc',
      anio_servicio: '2026-2027',
      titulo_publicacion:
        'Programa de la asamblea de circuito con el superintendente de circuito 2026-2027',
      tema: 'El que confía en Jehová es feliz',
      texto_biblico: 'Proverbios 16:20',
      hora_inicio: '09:40',
      imagen_url: 'https://cms-imgp.jw-cdn.org/img/p/1102027245/univ/art/1102027245_univ_lsr_lg.jpg',
      jw_org_url:
        'https://www.jw.org/es/biblioteca/programas/Programa-de-la-asamblea-de-circuito-con-el-superintendente-de-circuito-2026-2027/',
    })

    const resuelto = resolverDatosAsambleaEvento({
      tipo_evento: 'asamblea_circuito',
      subtipo_evento: 'con_sc',
      titulo_evento: 'Asamblea de Circuito: El que confía en Jehová es feliz',
      fecha_original: '2026-11-14',
      fecha_efectiva: '2026-11-14',
      hora_efectiva: '09:30',
      descripcion: 'Salón de Asambleas Norte',
      datos_programa: snapshot,
    })

    expect(resuelto.tienePrograma).toBe(true)
    expect(resuelto.subtipo_label).toBe('Con el Superintendente de Circuito')
    expect(resuelto.tema).toBe('El que confía en Jehová es feliz')
    expect(resuelto.texto_biblico).toBe('Proverbios 16:20')
    expect(resuelto.hora_inicio).toBe('09:30')
    expect(resuelto.hora_inicio_12).toBe('9:30 a. m.')
    expect(resuelto.descripcion).toBe('Salón de Asambleas Norte')
    expect(resuelto.indicaciones_busqueda.jwLibrary).toContain('Biblioteca → Programas')
  })

  it('mantiene retrocompatibilidad con eventos legados de asamblea sin datos_programa', () => {
    const resuelto = resolverDatosAsambleaEvento({
      tipo_evento: 'asamblea_circuito',
      titulo_evento: 'Asamblea de Circuito',
      fecha_original: '2026-11-14',
      descripcion: 'Nota general',
    })

    expect(resuelto.esCircuito).toBe(true)
    expect(resuelto.tienePrograma).toBe(false)
    expect(resuelto.subtipo).toBeNull()
    expect(resuelto.indicaciones_busqueda).toBeNull()
  })

  it('resuelve Asamblea Regional con rango de 3 días, lugar y programa JW.org sin subtipo', () => {
    const snapshot = normalizarSnapshotPrograma({
      pub_code: 'co-pgm26',
      tipo_asamblea: 'asamblea_regional',
      subtipo: null,
      anio_servicio: '2026',
      titulo_publicacion: 'Programa de la asamblea regional 2026',
      tema: 'Felices para siempre',
      hora_inicio: '09:20',
      imagen_url: 'https://cms-imgp.jw-cdn.org/img/p/1102026193/univ/art/1102026193_univ_lsr_lg.jpg',
    })

    const resuelto = resolverDatosAsambleaEvento({
      tipo_evento: 'asamblea_regional',
      titulo_evento: 'Asamblea Regional: Felices para siempre',
      fecha_original: '2026-07-17',
      fecha_efectiva: '2026-07-17',
      hora_efectiva: '09:20',
      lugar: 'Centro de Convenciones Metropolitano',
      datos_programa: snapshot,
    })

    expect(resuelto.esRegional).toBe(true)
    expect(resuelto.subtipo).toBeNull()
    expect(resuelto.pub_code).toBe('co-pgm26')
    expect(resuelto.fecha_fin_iso).toBe('2026-07-19')
    expect(resuelto.fecha_legible).toContain('–')
    expect(resuelto.hora_inicio_12).toBe('9:20 a. m.')
    expect(resuelto.lugar).toBe('Centro de Convenciones Metropolitano')
    expect(resuelto.indicaciones_busqueda.jwLibrary).toContain('asamblea regional 2026')
  })

  it('resuelve Conmemoración con lugar y aplica regla de cancelación según día de la semana', () => {
    const evtEntreSemana = {
      tipo_evento: 'conmemoracion',
      titulo_evento: 'Conmemoración de la muerte de Cristo',
      fecha_original: '2026-04-02', // Jueves
      fecha_efectiva: '2026-04-02',
      hora_efectiva: '19:30',
      lugar: 'Salón del Reino El Recreo',
      descripcion: 'Discurso especial tras la puesta del sol',
    }
    const conm = resolverDatosConmemoracionEvento(evtEntreSemana)
    expect(conm.lugar).toBe('Salón del Reino El Recreo')
    expect(conm.hora_inicio_12).toBe('7:30 p. m.')

    const sem = { id: 's1', fecha_inicio: '2026-03-30', fecha_fin: '2026-04-05' }
    const impactoJueves = getImpactoEventoSemana(sem, [evtEntreSemana])
    expect(impactoJueves.esConmemoracion).toBe(true)
    expect(impactoJueves.cancelaEntreSemana).toBe(true)
    expect(impactoJueves.lugar).toBe('Salón del Reino El Recreo')

    const evtSabado = {
      ...evtEntreSemana,
      fecha_original: '2026-04-04', // Sábado
      fecha_efectiva: '2026-04-04',
    }
    const impactoSabado = getImpactoEventoSemana(sem, [evtSabado])
    expect(impactoSabado.esConmemoracion).toBe(true)
    expect(impactoSabado.cancelaEntreSemana).toBe(false)
  })
})
