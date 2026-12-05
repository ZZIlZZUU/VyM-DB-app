import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import ProgramaSplitPaneView from './ProgramaSplitPaneView'

const PERSONAS_MOCK = [
  { clave: 'A-001', nombre: 'Carlos Hernández', lista: 'Anc/SM', sexo: 'M', estatus: 'Anciano', activo: true },
  { clave: 'M-001', nombre: 'Sofía Morales', lista: 'Mat', sexo: 'F', estatus: 'Matriculada bautizada', activo: true },
  { clave: 'M-002', nombre: 'Valeria Domínguez', lista: 'Mat', sexo: 'F', estatus: 'Matriculada', activo: true },
]

const SEMANAS_MOCK = [
  {
    id: 'sem-1',
    fecha_inicio: '2026-11-16',
    fecha_fin: '2026-11-22',
    mes: 'Noviembre',
    capitulo_biblico: 'Isaías 61-63',
    cancion_apertura: 12,
    cancion_vc: 94,
    cancion_cierre: 61,
    estado_revision: 'en_revision',
    notas_revision: 'Confirmar disponibilidad de Sofía Morales',
  },
  {
    id: 'sem-2',
    fecha_inicio: '2026-11-23',
    fecha_fin: '2026-11-29',
    mes: 'Noviembre',
    capitulo_biblico: 'Isaías 64-66',
    cancion_apertura: 38,
    cancion_vc: 101,
    cancion_cierre: 144,
    estado_revision: 'verificada',
    notas_revision: '',
  },
  {
    id: 'sem-3',
    fecha_inicio: '2026-12-07',
    fecha_fin: '2026-12-13',
    mes: 'Diciembre',
    capitulo_biblico: 'Jeremías 5-7',
    estado_revision: 'borrador',
  },
]

const PARTES_MOCK = [
  { id: 'p-1', semana_id: 'sem-1', seccion: 'APERTURA', tipo_asignacion: 'P', titulo: 'Presidente', numero_parte: 1, requiere_ayudante: false },
  { id: 'p-2', semana_id: 'sem-1', seccion: 'SMT', tipo_asignacion: 'SMT_EST', titulo: 'Empiece conversaciones', duracion_min: 3, numero_parte: 2, requiere_ayudante: true },
  { id: 'p-3', semana_id: 'sem-2', seccion: 'VC', tipo_asignacion: 'EBC_CON', titulo: 'Estudio bíblico', duracion_min: 30, numero_parte: 1, requiere_ayudante: false },
]

const ASIGNACIONES_MOCK = [
  { id: 'as-1', parte_id: 'p-1', rol: 'principal', clave: 'A-001', confirmado: true, participacion_id: 10 },
  { id: 'as-2', parte_id: 'p-2', rol: 'principal', clave: 'M-001', confirmado: false, participacion_id: null },
  { id: 'as-3', parte_id: 'p-2', rol: 'ayudante', clave: 'M-002', confirmado: false, participacion_id: null },
]

const EVENTOS_MOCK = [
  {
    id: 'ev-sc',
    semana_id: 'sem-2',
    tipo_evento: 'visita_sc',
    titulo_evento: 'Visita del SC',
    fecha_original: '2026-11-24',
    fecha_efectiva: '2026-11-24',
    nombre_visitante: 'Alejandro Guanaco',
    oracion_visitante: true,
  },
  {
    id: 'ev-as',
    semana_id: 'sem-3',
    tipo_evento: 'asamblea_regional',
    titulo_evento: 'Asamblea Regional 2026',
    fecha_original: '2026-12-11',
    fecha_efectiva: '2026-12-11',
  },
]

function buildBaseProps(overrides = {}) {
  const estadoPorSemanaMap = new Map([
    ['sem-1', { estado: { totalPartes: 2, asignadas: 2, confirmadas: 1, alertasCount: 0, faltanAyudantes: 0, hayReconfirmaciones: false, pct: 50, esCompleta: false, esCancelada: false, estadoRevision: 'en_revision' }, historial: [] }],
    ['sem-2', { estado: { totalPartes: 1, asignadas: 1, confirmadas: 1, alertasCount: 0, faltanAyudantes: 0, hayReconfirmaciones: false, pct: 100, esCompleta: true, esCancelada: false, estadoRevision: 'verificada' }, historial: [] }],
    ['sem-3', { estado: { totalPartes: 0, asignadas: 0, confirmadas: 0, alertasCount: 0, faltanAyudantes: 0, hayReconfirmaciones: false, pct: 100, esCompleta: true, esCancelada: true, estadoRevision: 'borrador' }, historial: [] }],
  ])

  return {
    semanasPrograma: SEMANAS_MOCK,
    semanasFiltradas: SEMANAS_MOCK,
    partes: PARTES_MOCK,
    asignaciones: ASIGNACIONES_MOCK,
    personas: PERSONAS_MOCK,
    historial: [],
    estadoPorSemanaMap,
    resumenProgresoPrograma: {
      totalPartes: 3,
      totalAsignaciones: 2,
      pctGlobal: 67,
      semanasOperativas: 2,
      semanasVerificadas: 1,
      semanasEnRevision: 1,
      semanasConAlertas: 0,
      semanasPendientes: 1,
      totalAlertas: 0,
    },
    eventos: EVENTOS_MOCK,
    config: { diaReunionEntreSemana: 'Martes', diaReunionFinSemana: 'Sábado' },
    modoLectura: false,
    filtroEstado: 'todas',
    setFiltroEstado: vi.fn(),
    busquedaParticipante: '',
    setBusquedaParticipante: vi.fn(),
    selectedWeekId: 'sem-1',
    onSelectWeek: vi.fn(),
    onAsignar: vi.fn(),
    onQuitar: vi.fn(),
    onIntercambiar: vi.fn(),
    onConfirmar: vi.fn(),
    onConfirmarTodo: vi.fn(),
    onEliminarSemana: vi.fn(),
    onLimpiarAsignaciones: vi.fn(),
    onCambiarEstadoRevision: vi.fn(),
    onCambiarEstadoRevisionPrograma: vi.fn(),
    savingRevisionPrograma: false,
    onRevisarSemana: vi.fn(),
    onSugerirSemana: vi.fn(),
    ...overrides,
  }
}

describe('ProgramaSplitPaneView', () => {
  it('renderiza el rail agrupado por mes y el lienzo enfocado con sus filas y notas', () => {
    const html = renderToString(<ProgramaSplitPaneView {...buildBaseProps()} />)

    expect(html).toContain('Pulso del programa:')
    expect(html).toContain('Noviembre')
    expect(html).toContain('Diciembre')
    expect(html).toContain('Isaías 61-63')
    expect(html).toContain('Confirmar disponibilidad de Sofía Morales')
    expect(html).toContain('Empiece conversaciones')
  })

  it('renderiza semanas de Visita del SC y de Asamblea Regional', () => {
    const htmlVisita = renderToString(
      <ProgramaSplitPaneView {...buildBaseProps({ selectedWeekId: 'sem-2' })} />
    )
    expect(htmlVisita).toContain('Alejandro Guanaco')
    expect(htmlVisita).toContain('Discurso del Superintendente')

    const htmlAsamblea = renderToString(
      <ProgramaSplitPaneView {...buildBaseProps({ selectedWeekId: 'sem-3' })} />
    )
    expect(htmlAsamblea).toContain('Asamblea Regional 2026')
    expect(htmlAsamblea).toContain('Sin reunión ordinaria')
  })

  it('muestra estado vacío cuando ninguna semana coincide con los filtros', () => {
    const html = renderToString(
      <ProgramaSplitPaneView {...buildBaseProps({ semanasFiltradas: [] })} />
    )
    expect(html).toContain('Ninguna semana coincide con los filtros aplicados')
    expect(html).toContain('Limpiar filtros')
  })
})
