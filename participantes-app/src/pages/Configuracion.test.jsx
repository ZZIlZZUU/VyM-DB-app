import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import Configuracion from './Configuracion'

vi.mock('../lib/supabase', () => ({
  supabase: {
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => ({}),
    from: () => ({
      select: () => ({
        order: () => Promise.resolve({ data: [] }),
        eq: () => ({ single: () => Promise.resolve({ data: null }) }),
      }),
    }),
  },
}))

vi.mock('../hooks/useConfiguracion', () => ({
  useConfiguracion: () => ({
    config: {
      nombreCongregacion: 'Congregación Central',
      diaReunionEntreSemana: 'Martes',
      horaReunionEntreSemana: '19:30',
      diaReunionFinSemana: 'Sábado',
      horaReunionFinSemana: '18:00',
    },
    loading: false,
    saving: false,
    guardarConfiguracion: vi.fn(),
  }),
}))

describe('Configuracion', () => {
  it('renderiza la sección consolidada sin pestaña de Eventos ni campos sin uso', () => {
    const html = renderToString(<Configuracion onNavigate={() => {}} />)
    expect(html).toContain('Configuración')
    expect(html).toContain('Congregación y Reuniones')
    expect(html).toContain('Horarios y Tiempos S-140')
    expect(html).toContain('Abrir Calendario')
    expect(html).not.toContain('Eventos y Excepciones')
    expect(html).not.toContain('Habilitar Sala Auxiliar')
    expect(html).not.toContain('Dirección del Salón del Reino')
  })

  it('renderiza la pestaña horarios cuando initialTab es horarios', () => {
    const html = renderToString(<Configuracion initialTab="horarios" onNavigate={() => {}} />)
    expect(html).toContain('Simulador S-140')
    expect(html).toContain('Restablecer estándar')
    expect(html).toContain('TESOROS DE LA BIBLIA')
  })

  it('hace fallback seguro a la pestaña general si recibe un initialTab inválido', () => {
    const html = renderToString(<Configuracion initialTab="historial" onNavigate={() => {}} />)
    expect(html).toContain('Identidad de la Congregación')
    expect(html).toContain('Días de Reunión Base')
  })
})
