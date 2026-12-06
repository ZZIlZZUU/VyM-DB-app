import { describe, it, expect } from 'vitest'
import {
  TIPO_META,
  buildMatrizReworkIndex,
  calcularKpisMatriz,
  filtrarRegistrosPorAnio,
  formatCellBadges,
  getAniosDisponibles,
  getMesIndicesVentana,
  getTipoMeta,
  getTiposPermitidosRework,
  normalizarTipoMatriz,
  ordenarPersonasMatriz,
} from './matrizReworkUtils'

describe('matrizReworkUtils', () => {
  it('normaliza códigos de BD y Programa y distingue estilos TB vs VC', () => {
    expect(normalizarTipoMatriz('SMT_DSC')).toBe('DSC')
    expect(normalizarTipoMatriz('DSC')).toBe('DSC')
    expect(normalizarTipoMatriz('ORACION_C')).toBe('OC')
    expect(normalizarTipoMatriz('OC')).toBe('OC')
    expect(normalizarTipoMatriz('EBC_CON')).toBe('EBC')
    expect(normalizarTipoMatriz('SMT_EST')).toBe('T')
    expect(normalizarTipoMatriz('SMT_AYU_F')).toBe('A')

    expect(TIPO_META.TB.badgeClass).not.toBe(TIPO_META.VC.badgeClass)
    expect(getTipoMeta('SMT_DSC').code).toBe('DSC')
    expect(getTipoMeta('ORACION_C').peso).toBe(0)
  })

  it('extrae años disponibles y filtra registros por año', () => {
    const registros = [
      { id: 1, clave: 'M-001', fecha: '2025-03-10', mes: 'Marzo', tipo: 'T' },
      { id: 2, clave: 'M-001', fecha: '2026-04-12', mes: 'Abril', tipo: 'A' },
      { id: 3, clave: 'A-001', fecha: '', mes: 'Mayo', tipo: 'P' },
    ]

    const anios = getAniosDisponibles(registros, '2026')
    expect(anios).toContain('2026')
    expect(anios).toContain('2025')
    expect(Number(anios[0])).toBeGreaterThanOrEqual(Number(anios[1]))

    expect(filtrarRegistrosPorAnio(registros, '2026')).toHaveLength(1)
    expect(filtrarRegistrosPorAnio(registros, '2025')).toHaveLength(1)
    expect(filtrarRegistrosPorAnio(registros, 'ALL')).toHaveLength(3)
  })

  it('construye índice O(1) ordenado por fecha con totales mensuales y distribución de roles', () => {
    const registros = [
      { id: 1, clave: 'M-001', fecha: '2026-03-24', mes: 'Marzo', tipo: 'A' },
      { id: 2, clave: 'M-001', fecha: '2026-03-05', mes: 'Marzo', tipo: 'SMT_DSC' },
      { id: 3, clave: 'M-001', fecha: '2026-03-12', mes: 'Marzo', tipo: 'T' },
      { id: 4, clave: 'A-001', fecha: '2026-01-14', mes: 'Enero', tipo: 'P' },
    ]

    const { byClaveMes, totalByClave, totalByMes, tiposCountByClave, maxTotalPersona } =
      buildMatrizReworkIndex(registros)

    expect(totalByClave.get('M-001')).toBe(3)
    expect(totalByClave.get('A-001')).toBe(1)
    expect(maxTotalPersona).toBe(3)
    expect(totalByMes[0]).toBe(1) // Enero
    expect(totalByMes[2]).toBe(3) // Marzo

    const marzoM001 = byClaveMes.get('M-001').get('Marzo')
    expect(marzoM001.map(r => r.fecha)).toEqual(['2026-03-05', '2026-03-12', '2026-03-24'])

    const distM001 = tiposCountByClave.get('M-001')
    expect(distM001).toHaveLength(3)
    expect(distM001.map(d => d.code).sort()).toEqual(['A', 'DSC', 'T'])
  })

  it('formatea badges por celda conteniendo hasta 3 visibles y calculando overflow +N', () => {
    expect(formatCellBadges([], 3)).toEqual({
      visible: [],
      overflowCount: 0,
      total: 0,
      tooltipText: '',
    })

    const one = formatCellBadges([{ id: 1, fecha: '2026-04-07', tipo: 'T' }], 3)
    expect(one.visible).toHaveLength(1)
    expect(one.visible[0].code).toBe('T')
    expect(one.visible[0].day).toBe('7')
    expect(one.overflowCount).toBe(0)

    const three = formatCellBadges(
      [
        { id: 1, fecha: '2026-04-02', tipo: 'T' },
        { id: 2, fecha: '2026-04-09', tipo: 'A' },
        { id: 3, fecha: '2026-04-16', tipo: 'ORACION_C' },
      ],
      3
    )
    expect(three.visible).toHaveLength(3)
    expect(three.visible[2].code).toBe('OC')
    expect(three.overflowCount).toBe(0)

    const five = formatCellBadges(
      [
        { id: 1, fecha: '2026-04-01', tipo: 'P' },
        { id: 2, fecha: '2026-04-08', tipo: 'TB' },
        { id: 3, fecha: '2026-04-15', tipo: 'PE' },
        { id: 4, fecha: '2026-04-22', tipo: 'VC' },
        { id: 5, fecha: '2026-04-29', tipo: 'OC' },
      ],
      3
    )
    expect(five.visible).toHaveLength(3)
    expect(five.overflowCount).toBe(2)
    expect(five.total).toBe(5)
    expect(five.tooltipText).toContain('VC (Nuestra Vida Cristiana)')
  })

  it('calcula KPIs, ordena participantes y genera ventanas de meses correctamente', () => {
    const personas = [
      { clave: 'A-001', nombre: 'Carlos' },
      { clave: 'M-001', nombre: 'Ana' },
      { clave: 'M-002', nombre: 'Beatriz' },
    ]
    const totalByClave = new Map([
      ['A-001', 4],
      ['M-001', 1],
      ['M-002', 0],
    ])
    const ultMap = new Map([
      ['A-001', { mesesSinParticipar: 0, alertaRezago: false }],
      ['M-001', { mesesSinParticipar: 3, alertaRezago: true }],
      ['M-002', { mesesSinParticipar: null, alertaRezago: true }],
    ])

    const kpis = calcularKpisMatriz(personas, totalByClave, ultMap)
    expect(kpis.totalPersonas).toBe(3)
    expect(kpis.conParticipacion).toBe(2)
    expect(kpis.sinParticipacion).toBe(1)
    expect(kpis.rezagados).toBe(2)
    expect(kpis.coberturaPct).toBe(67)
    expect(kpis.totalAsignaciones).toBe(5)
    expect(kpis.promedioPorPersona).toBe(1.7)

    expect(ordenarPersonasMatriz(personas, 'carga_asc', totalByClave, ultMap).map(p => p.clave)).toEqual([
      'M-002',
      'M-001',
      'A-001',
    ])
    expect(ordenarPersonasMatriz(personas, 'carga_desc', totalByClave, ultMap).map(p => p.clave)).toEqual([
      'A-001',
      'M-001',
      'M-002',
    ])
    expect(ordenarPersonasMatriz(personas, 'rezago_desc', totalByClave, ultMap).map(p => p.clave)).toEqual([
      'M-002',
      'M-001',
      'A-001',
    ])

    expect(getMesIndicesVentana('full', 5)).toHaveLength(12)
    expect(getMesIndicesVentana('s1', 5)).toEqual([0, 1, 2, 3, 4, 5])
    expect(getMesIndicesVentana('s2', 5)).toEqual([6, 7, 8, 9, 10, 11])
    expect(getMesIndicesVentana('last6', 8)).toEqual([3, 4, 5, 6, 7, 8])

    expect(getTiposPermitidosRework({ lista: 'Mat', sexo: 'F' })).toEqual(['T', 'A'])
    expect(getTiposPermitidosRework({ lista: 'Anc/SM', estatus: 'Anciano' })).toContain('VC')
  })
})
