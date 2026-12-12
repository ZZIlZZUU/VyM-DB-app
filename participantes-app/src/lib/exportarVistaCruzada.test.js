import { describe, it, expect } from 'vitest'
import {
  construirCSVVistaCruzada,
  escapeCsvCell,
  generarNombreArchivoVistaCruzada,
} from './exportarVistaCruzada'

const PERSONAS_BASE = [
  { clave: 'A-002', nombre: 'Roberto Díaz', lista: 'Anc/SM', sexo: 'M', estatus: 'Anciano', activo: true },
  { clave: 'M-002', nombre: 'Luis Pérez', lista: 'Mat', sexo: 'M', estatus: 'Matriculado', activo: false },
  { clave: 'A-001', nombre: 'Carlos Ruiz', lista: 'Anc/SM', sexo: 'M', estatus: 'Siervo Ministerial', activo: true },
  { clave: 'M-001', nombre: 'Ana Gómez', lista: 'Mat', sexo: 'F', estatus: 'Matriculada', activo: true },
]

const PARTICIPACIONES_BASE = [
  { id: 1, clave: 'M-001', fecha: '2026-01-13', mes: 'Enero', tipo: 'SMT_EST' },
  { id: 2, clave: 'M-001', fecha: '2026-03-10', mes: 'Marzo', tipo: 'SMT_AYU_F' },
  { id: 3, clave: 'M-002', fecha: '2026-02-17', mes: 'Febrero', tipo: 'ORACION_C' },
  { id: 4, clave: 'M-002', fecha: '2026-02-03', mes: 'Febrero', tipo: 'LB' },
  { id: 5, clave: 'A-001', fecha: '2026-01-20', mes: 'Enero', tipo: 'TB' },
  { id: 6, clave: 'A-001', fecha: '2026-01-06', mes: 'Enero', tipo: 'P' },
  { id: 7, clave: 'A-001', fecha: '2026-03-17', mes: 'Marzo', tipo: 'EBC_CON' },
  { id: 8, clave: 'A-002', fecha: '2025-11-11', mes: 'Noviembre', tipo: 'SMT_DSC' },
]

describe('exportarVistaCruzada', () => {
  it('genera el encabezado exacto y separa Matriculados y SM/Ancianos con una fila en blanco en modo ambos', () => {
    const res = construirCSVVistaCruzada({
      personas: PERSONAS_BASE,
      participaciones: PARTICIPACIONES_BASE,
      alcance: 'ambos',
      anio: '2026',
    })

    const lines = res.csv.split('\n')

    expect(lines[0]).toBe(
      'Nombre,Enero,Febrero,Marzo,Abril,Mayo,Junio,Julio,Agosto,Septiembre,Octubre,Noviembre,Diciembre,Total'
    )

    // 1 header + 2 Mat + 1 blank separator + 2 Anc/SM = 6 lines
    expect(lines).toHaveLength(6)

    // Matriculados primero (A-Z), incluyendo inactivos (Luis Pérez)
    expect(lines[1]).toBe('Ana Gómez,T,,A,,,,,,,,,,2')
    expect(lines[2]).toBe('Luis Pérez,,LB / OC,,,,,,,,,,,2')

    // Fila completamente en blanco (14 columnas vacías -> 13 comas)
    expect(lines[3]).toBe(',,,,,,,,,,,,,')

    // SM / Ancianos debajo (A-Z), con orden cronológico y códigos normalizados
    expect(lines[4]).toBe('Carlos Ruiz,P / TB,,EBC,,,,,,,,,,3')
    expect(lines[5]).toBe('Roberto Díaz,,,,,,,,,,,,,0')

    expect(res.filename).toBe('vista_cruzada_ambos_2026.csv')
    expect(res.totalFilasPersonas).toBe(4)
    expect(res.totalMatriculados).toBe(2)
    expect(res.totalAncSm).toBe(2)
    expect(res.totalParticipaciones).toBe(7)
  })

  it('exporta solo Matriculados sin fila en blanco ni SM/Ancianos', () => {
    const res = construirCSVVistaCruzada({
      personas: PERSONAS_BASE,
      participaciones: PARTICIPACIONES_BASE,
      alcance: 'Mat',
      anio: '2026',
    })

    const lines = res.csv.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toBe('Ana Gómez,T,,A,,,,,,,,,,2')
    expect(lines[2]).toBe('Luis Pérez,,LB / OC,,,,,,,,,,,2')
    expect(res.filename).toBe('vista_cruzada_matriculados_2026.csv')
    expect(res.totalMatriculados).toBe(2)
    expect(res.totalAncSm).toBe(0)
  })

  it('exporta solo SM/Ancianos sin fila en blanco ni Matriculados', () => {
    const res = construirCSVVistaCruzada({
      personas: PERSONAS_BASE,
      participaciones: PARTICIPACIONES_BASE,
      alcance: 'Anc/SM',
      anio: '2026',
    })

    const lines = res.csv.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toBe('Carlos Ruiz,P / TB,,EBC,,,,,,,,,,3')
    expect(lines[2]).toBe('Roberto Díaz,,,,,,,,,,,,,0')
    expect(res.filename).toBe('vista_cruzada_sm_ancianos_2026.csv')
    expect(res.totalMatriculados).toBe(0)
    expect(res.totalAncSm).toBe(2)
  })

  it('incluye registros de todos los años cuando anio es ALL y usa sufijo historico', () => {
    const res = construirCSVVistaCruzada({
      personas: PERSONAS_BASE,
      participaciones: PARTICIPACIONES_BASE,
      alcance: 'Anc/SM',
      anio: 'ALL',
    })

    const lines = res.csv.split('\n')
    expect(lines[2]).toBe('Roberto Díaz,,,,,,,,,,,DSC,,1')
    expect(res.filename).toBe('vista_cruzada_sm_ancianos_historico.csv')
    expect(res.totalParticipaciones).toBe(4)
  })

  it('no inserta fila separadora sobrante en modo ambos si uno de los grupos está vacío', () => {
    const soloMat = PERSONAS_BASE.filter(p => p.lista === 'Mat')
    const res = construirCSVVistaCruzada({
      personas: soloMat,
      participaciones: PARTICIPACIONES_BASE,
      alcance: 'ambos',
      anio: '2026',
    })

    const lines = res.csv.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines).not.toContain(',,,,,,,,,,,,,')
  })

  it('escapa correctamente nombres con comas o comillas según RFC 4180', () => {
    expect(escapeCsvCell('López, Juan "Jr"')).toBe('"López, Juan ""Jr"""')

    const res = construirCSVVistaCruzada({
      personas: [{ clave: 'M-999', nombre: 'López, Juan "Jr"', lista: 'Mat', activo: true }],
      participaciones: [{ id: 10, clave: 'M-999', fecha: '2026-05-05', mes: 'Mayo', tipo: 'T' }],
      alcance: 'Mat',
      anio: '2026',
    })

    const lines = res.csv.split('\n')
    expect(lines[1]).toBe('"López, Juan ""Jr""",,,,,T,,,,,,,,1')
  })

  it('genera nombres de archivo consistentes', () => {
    expect(generarNombreArchivoVistaCruzada('Mat', '2026')).toBe('vista_cruzada_matriculados_2026.csv')
    expect(generarNombreArchivoVistaCruzada('Anc/SM', '2025')).toBe('vista_cruzada_sm_ancianos_2025.csv')
    expect(generarNombreArchivoVistaCruzada('ambos', 'ALL')).toBe('vista_cruzada_ambos_historico.csv')
  })
})
