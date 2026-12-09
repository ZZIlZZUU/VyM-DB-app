import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import CompletarRegistro from './CompletarRegistro'

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}))

describe('CompletarRegistro', () => {
  it('renderiza la vista dedicada de registro por invitación', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/completar-registro']}>
        <CompletarRegistro />
      </MemoryRouter>
    )
    expect(html).toContain('Invitación privada')
    expect(html).toContain('Completa tu registro')
    expect(html).toContain('Acceso privado solo por invitación')
  })
})
