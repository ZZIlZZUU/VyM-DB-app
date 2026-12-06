import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import MatrizAnualRework from './MatrizAnualRework'
import { MatrizReworkCellModal } from '../components/matriz/MatrizReworkCellModal'

const mockState = {
  personas: [],
  participaciones: [],
  eventos: [],
}

vi.mock('../core/queries/useAppQueries', () => ({
  usePersonasQuery: () => ({
    data: mockState.personas,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useParticipacionesQuery: () => ({
    data: mockState.participaciones,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}))

vi.mock('../hooks/useConfiguracion', () => ({
  useConfiguracion: () => ({
    config: {
      anioEnCurso: '2026',
      diaReunionEntreSemana: 'Martes',
      diaReunionFinSemana: 'Sábado',
    },
  }),
}))

vi.mock('../hooks/useEventosReunion', () => ({
  useEventosReunion: () => ({
    eventos: mockState.eventos,
  }),
}))

describe('MatrizAnualRework', () => {
  beforeEach(() => {
    mockState.personas = []
    mockState.participaciones = []
    mockState.eventos = []
  })

  it('renderiza estado vacío cuando no hay participantes activos', () => {
    const html = renderToString(<MatrizAnualRework onNavigate={vi.fn()} />)
    expect(html).toContain('Matriz anual')
    expect(html).not.toContain('Mapa de calor')
    expect(html).toContain('role="separator"')
    expect(html).toContain('Ocultar resumen')
    expect(html).toContain('Filtros')
    expect(html).toContain('Cobertura anual')
    expect(html).toContain('Sin participantes para mostrar')
  })

  it('muestra badges coloreados de asignaciones e indicador +N cuando hay más de 3 en una celda', () => {
    mockState.personas = [
      {
        clave: 'M-001',
        nombre: 'Elena García',
        lista: 'Mat',
        sexo: 'F',
        estatus: 'Matriculada',
        activo: true,
      },
      {
        clave: 'A-001',
        nombre: 'Roberto Díaz',
        lista: 'Anc/SM',
        sexo: 'M',
        estatus: 'Anciano',
        activo: true,
      },
    ]

    mockState.participaciones = [
      { id: 1, clave: 'M-001', fecha: '2026-03-04', mes: 'Marzo', tipo: 'T' },
      { id: 2, clave: 'M-001', fecha: '2026-03-18', mes: 'Marzo', tipo: 'A' },
      { id: 3, clave: 'A-001', fecha: '2026-04-01', mes: 'Abril', tipo: 'P' },
      { id: 4, clave: 'A-001', fecha: '2026-04-08', mes: 'Abril', tipo: 'SMT_DSC' },
      { id: 5, clave: 'A-001', fecha: '2026-04-15', mes: 'Abril', tipo: 'TB' },
      { id: 6, clave: 'A-001', fecha: '2026-04-22', mes: 'Abril', tipo: 'ORACION_C' },
      { id: 7, clave: 'A-001', fecha: '2026-04-29', mes: 'Abril', tipo: 'VC' },
    ]

    const html = renderToString(<MatrizAnualRework onNavigate={vi.fn()} />)
    expect(html).toContain('Elena García')
    expect(html).toContain('Roberto Díaz')
    expect(html).toContain('Cobertura anual')
    expect(html).toContain('Asignaciones registradas')
    expect(html).toContain('bg-emerald-500/12')
    expect(html).toContain('bg-blue-500/12')
    expect(html).toContain('bg-purple-500/12')
    expect(html).toContain('bg-yellow-500/14')
    expect(html).toContain('bg-teal-500/12')
    expect(html).toContain('+2')
    expect(html).toContain('matriz-rework-table')
    expect(html).not.toContain('backdrop-blur-xs')
  })

  it('renderiza MatrizReworkCellModal de solo lectura sin formulario para agregar asignaciones', () => {
    const persona = {
      clave: 'A-001',
      nombre: 'Roberto Díaz',
      lista: 'Anc/SM',
      sexo: 'M',
      estatus: 'Anciano',
    }
    const registros = [
      {
        id: 10,
        clave: 'A-001',
        fecha: '2026-04-08',
        mes: 'Abril',
        tipo: 'SMT_DSC',
        observaciones: 'Sala principal',
      },
    ]

    const html = renderToString(
      <MatrizReworkCellModal
        open
        onClose={vi.fn()}
        persona={persona}
        mesIdx={3}
        anio="2026"
        onChangeMesIdx={vi.fn()}
        registros={registros}
        totalAnual={1}
        tiposDist={[{ code: 'DSC', count: 1, barClass: 'bg-yellow-500' }]}
        ultimaInfo={{ textoUltimaVez: 'Hace 1 mes', alertaRezago: false }}
        eventos={[]}
        onNavigate={vi.fn()}
      />
    )

    expect(html).toContain('Roberto Díaz — Abril')
    expect(html).toContain('Discurso SMT')
    expect(html).toContain('Sala principal')
    expect(html).toContain('Ver perfil')
    expect(html).toContain('Ver en Programa')
    expect(html).not.toContain('Agregar asignación')
    expect(html).not.toContain('Registrar participación manual')
  })
})
