import { describe, it, expect } from 'vitest'
import {
  S140_PALETAS,
  DEFAULT_S140_PLANTILLA,
  normalizarHex,
  normalizarPlantillaS140,
  resolverColoresPlantilla,
  resolverSemanasPorPagina,
  sonPlantillasIguales,
} from './s140PlantillaConfig'

describe('s140PlantillaConfig', () => {
  it('define las paletas actual y clásica con los códigos institucionales exactos', () => {
    expect(S140_PALETAS.actual.tb).toBe('#3A7E89')
    expect(S140_PALETAS.actual.smt).toBe('#D58E00')
    expect(S140_PALETAS.actual.vc).toBe('#BE2D11')

    expect(S140_PALETAS.clasico.tb).toBe('#5C5D5F')
    expect(S140_PALETAS.clasico.smt).toBe('#C18626')
    expect(S140_PALETAS.clasico.vc).toBe('#942926')
  })

  it('normaliza códigos hex y valores inválidos hacia defaults seguros', () => {
    expect(normalizarHex('#5c5d5f')).toBe('#5C5D5F')
    expect(normalizarHex('c18626')).toBe('#C18626')
    expect(normalizarHex('invalido', '#942926')).toBe('#942926')

    const norm = normalizarPlantillaS140({
      paletaId: 'desconocida',
      densidad: 'ultra',
      semanasPorPagina: '99',
      mostrarHorarios: false,
      coloresPersonalizados: { tb: '123456', smt: 'bad', vc: '#abcdef' },
    })

    expect(norm.paletaId).toBe(DEFAULT_S140_PLANTILLA.paletaId)
    expect(norm.densidad).toBe('baja')
    expect(norm.semanasPorPagina).toBe('auto')
    expect(norm.mostrarHorarios).toBe(false)
    expect(norm.coloresPersonalizados).toEqual({
      tb: '#123456',
      smt: DEFAULT_S140_PLANTILLA.coloresPersonalizados.smt,
      vc: '#ABCDEF',
    })
  })

  it('resuelve colores para CSS y OpenXML según paleta elegida', () => {
    const clasico = resolverColoresPlantilla({ paletaId: 'clasico' })
    expect(clasico.tb).toBe('#5C5D5F')
    expect(clasico.smt).toBe('#C18626')
    expect(clasico.vc).toBe('#942926')
    expect(clasico.tbHex).toBe('5C5D5F')
    expect(clasico.smtHex).toBe('C18626')
    expect(clasico.vcHex).toBe('942926')

    const pers = resolverColoresPlantilla({
      paletaId: 'personalizado',
      coloresPersonalizados: { tb: '#112233', smt: '#445566', vc: '#778899' },
    })
    expect(pers.tbHex).toBe('112233')
    expect(pers.smtHex).toBe('445566')
    expect(pers.vcHex).toBe('778899')
  })

  it('calcula semanas por página dinámicamente en modo auto y explícito', () => {
    expect(resolverSemanasPorPagina({ densidad: 'baja', semanasPorPagina: 'auto' })).toBe(2)
    expect(resolverSemanasPorPagina({ densidad: 'media', mostrarImagenesEpub: false, semanasPorPagina: 'auto' })).toBe(2)
    expect(resolverSemanasPorPagina({ densidad: 'media', mostrarImagenesEpub: true, estiloImagenEpub: 'banner', semanasPorPagina: 'auto' })).toBe(1)
    expect(resolverSemanasPorPagina({ densidad: 'media', mostrarImagenesEpub: true, estiloImagenEpub: 'lateral', semanasPorPagina: 'auto' })).toBe(2)
    expect(resolverSemanasPorPagina({ densidad: 'densa', semanasPorPagina: 'auto' })).toBe(1)
    expect(resolverSemanasPorPagina({ densidad: 'densa', semanasPorPagina: 2 })).toBe(2)
    expect(resolverSemanasPorPagina({ densidad: 'baja', semanasPorPagina: 1 })).toBe(1)
  })

  it('detecta igualdad y diferencias entre plantillas con sonPlantillasIguales', () => {
    expect(sonPlantillasIguales(DEFAULT_S140_PLANTILLA, { paletaId: 'actual' })).toBe(true)
    expect(sonPlantillasIguales(DEFAULT_S140_PLANTILLA, { paletaId: 'clasico' })).toBe(false)
  })
})
