import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import VistaSemanal from './VistaSemanal'

const mockState = {
  semanas: [],
  partes: [],
  asignaciones: [],
  personas: [],
  participaciones: [],
  eventos: [],
}

vi.mock('../core/queries/useAppQueries', () => ({
  useSemanasQuery: () => ({ data: mockState.semanas, isLoading: false, error: null }),
  usePartesQuery: () => ({ data: mockState.partes, isLoading: false, error: null }),
  useAsignacionesQuery: () => ({ data: mockState.asignaciones, isLoading: false, error: null }),
  usePersonasQuery: () => ({ data: mockState.personas, isLoading: false, error: null }),
  useParticipacionesQuery: () => ({ data: mockState.participaciones, isLoading: false, error: null }),
}))

vi.mock('../hooks/useConfiguracion', () => ({
  useConfiguracion: () => ({
    config: {
      nombreCongregacion: 'Congregación Demo',
      anioEnCurso: '2026',
      diaReunionEntreSemana: 'Martes',
      horaReunionEntreSemana: '19:30',
      diaReunionFinSemana: 'Sábado',
      horaReunionFinSemana: '18:00',
    },
  }),
}))

vi.mock('../hooks/useEventosReunion', () => ({
  useEventosReunion: () => ({
    eventos: mockState.eventos,
  }),
}))

function renderVista(props = {}) {
  return renderToString(
    <MemoryRouter>
      <VistaSemanal onNavigate={vi.fn()} {...props} />
    </MemoryRouter>
  )
}

describe('VistaSemanal', () => {
  beforeEach(() => {
    mockState.semanas = []
    mockState.partes = []
    mockState.asignaciones = []
    mockState.personas = []
    mockState.participaciones = []
    mockState.eventos = []
  })

  it('renderiza estado vacío sin errores cuando no hay semanas cargadas', () => {
    const html = renderVista()
    expect(html).toContain('Vista Semanal')
    expect(html).toContain('No hay datos para la semana seleccionada')
  })

  it('renderiza semana con partes, horarios, acciones rápidas y visitante SC', () => {
    mockState.semanas = [
      {
        id: 'sem-1',
        fecha_inicio: '2026-11-23',
        fecha_fin: '2026-11-29',
        mes: 'Noviembre',
        anio: 2026,
        capitulo_biblico: 'ISAÍAS 1-3',
        cancion_apertura: 12,
        cancion_vc: 45,
        cancion_cierre: 88,
        estado_revision: 'verificada',
      },
    ]
    mockState.personas = [
      { clave: 'A-001', nombre: 'Carlos Pérez', lista: 'Anc/SM', sexo: 'M', activo: true },
    ]
    mockState.partes = [
      { id: 'p-1', semana_id: 'sem-1', seccion: 'APERTURA', tipo_asignacion: 'P', numero_parte: 0, titulo: 'Presidente' },
      { id: 'p-2', semana_id: 'sem-1', seccion: 'VC', tipo_asignacion: 'EBC_CON', numero_parte: 6, titulo: 'Estudio bíblico', duracion_min: 30 },
      { id: 'p-3', semana_id: 'sem-1', seccion: 'VC', tipo_asignacion: 'LEBC', numero_parte: 6, titulo: 'Lector EBC' },
    ]
    mockState.asignaciones = [
      { id: 'a-1', parte_id: 'p-1', rol: 'principal', clave: 'A-001', confirmado: true },
    ]
    mockState.eventos = [
      {
        id: 'ev-1',
        semana_id: 'sem-1',
        tipo_evento: 'visita_sc',
        titulo_evento: 'Visita SC',
        nombre_visitante: 'Hno. Roberto Silva',
        oracion_visitante: true,
        fecha_original: '2026-11-24',
        fecha_efectiva: '2026-11-24',
      },
    ]

    const html = renderVista({ initialSemanaId: 'sem-1' })
    expect(html).toContain('23 - 29 de Noviembre')
    expect(html).toContain('Copiar resumen')
    expect(html).toContain('Editar en Programa')
    expect(html).toContain('Verificada')
    expect(html).toContain('Carlos Pérez')
    expect(html).toContain('Hno. Roberto Silva')
    expect(html).toContain('Omitida por visita')
  })
})
