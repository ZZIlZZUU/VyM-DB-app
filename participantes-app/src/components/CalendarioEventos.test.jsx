import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import { CalendarioEventos } from './CalendarioEventos'

const mockQueries = {
  semanas: [],
  partes: [],
  asignaciones: [],
  personas: [],
  participaciones: [],
  eventos: [],
}

vi.mock('../lib/supabase', () => ({
  supabase: {
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => ({}),
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [] }) }),
    }),
  },
}))

vi.mock('../core/queries/useAppQueries', () => ({
  useSemanasQuery: () => ({ data: mockQueries.semanas }),
  usePartesQuery: () => ({ data: mockQueries.partes }),
  useAsignacionesQuery: () => ({ data: mockQueries.asignaciones }),
  usePersonasQuery: () => ({ data: mockQueries.personas }),
  useParticipacionesQuery: () => ({ data: mockQueries.participaciones }),
}))

vi.mock('../hooks/useConfiguracion', () => ({
  useConfiguracion: () => ({
    config: {
      diaReunionEntreSemana: 'Martes',
      diaReunionFinSemana: 'Sábado',
      horaReunionEntreSemana: '19:30',
      horaReunionFinSemana: '18:00',
    },
  }),
}))

vi.mock('../hooks/useEventosReunion', () => ({
  useEventosReunion: () => ({
    eventos: mockQueries.eventos,
    loading: false,
    saving: false,
    guardarEvento: vi.fn(),
    eliminarEvento: vi.fn(),
  }),
}))

describe('CalendarioEventos component rendering', () => {
  beforeEach(() => {
    mockQueries.semanas = []
    mockQueries.partes = []
    mockQueries.asignaciones = []
    mockQueries.personas = []
    mockQueries.participaciones = []
    mockQueries.eventos = []
  })

  it('renderiza sin errores en modo standalone de solo lectura', () => {
    const html = renderToString(<CalendarioEventos standalone readOnly />)
    expect(html).toContain('Calendario de la Congregación')
    expect(html).toContain('Solo lectura')
    expect(html).not.toContain('Nuevo evento')
  })

  it('muestra botón Nuevo evento y Modo administrador cuando standalone y rol admin', () => {
    const html = renderToString(<CalendarioEventos standalone rol="admin" onNavigate={vi.fn()} />)
    expect(html).toContain('Calendario de la Congregación')
    expect(html).toContain('Modo administrador')
    expect(html).toContain('Nuevo evento')
    expect(html).toContain('Día seleccionado')
    expect(html).toContain('Agendar evento este día')
    expect(html).toContain('Semana seleccionada')
  })

  it('renderiza sin errores cuando se monta dentro de Configuracion', () => {
    const html = renderToString(
      <CalendarioEventos
        eventos={[]}
        semanas={[]}
        diaReunionEntreSemana="Martes"
        diaReunionFinSemana="Sábado"
        config={{}}
        rol="admin"
      />
    )
    expect(html).toContain('Nuevo evento')
    expect(html).not.toContain('Calendario de la Congregación')
  })

  it('renderiza con eventos existentes y estado S-140 de la semana actual', () => {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const day = now.getDay()
    const diffToMon = day === 0 ? -6 : 1 - day
    const mon = new Date(y, now.getMonth(), now.getDate() + diffToMon)
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6)
    const fmt = dt =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`

    const semanasMock = [
      {
        id: 'sem-act',
        fecha_inicio: fmt(mon),
        fecha_fin: fmt(sun),
        capitulo_biblico: 'SALMOS 1-5',
        estado_revision: 'verificada',
      },
    ]
    const eventosMock = [
      {
        id: '1',
        tipo_evento: 'asamblea_regional',
        titulo_evento: 'Asamblea Regional 2026',
        fecha_original: `${y}-${m}-16`,
        fecha_efectiva: `${y}-${m}-16`,
      },
    ]
    const html = renderToString(
      <CalendarioEventos
        eventos={eventosMock}
        semanas={semanasMock}
        diaReunionEntreSemana="Martes"
        diaReunionFinSemana="Sábado"
        config={{}}
        rol="admin"
        onNavigate={vi.fn()}
      />
    )
    expect(html).toContain('Asamblea Regional 2026')
    expect(html).toContain('Verificada')
    expect(html).toContain('Abrir en Programa S-140')
  })
})
