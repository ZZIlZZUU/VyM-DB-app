import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import Usuarios from './Usuarios'
import {
  validateInviteEmail,
  resolveInviteErrorMessage,
  resolveEstadoCuentaUsuario,
} from '../lib/usuariosInvite'

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: () => Promise.resolve({ data: { user: null } }),
      getSession: () => Promise.resolve({ data: { session: null } }),
    },
    from: () => ({
      select: () => ({
        ilike: () => ({ single: () => Promise.resolve({ data: null }) }),
      }),
    }),
  },
}))

vi.mock('../core/queries/useAppQueries', () => ({
  useUsuariosQuery: () => ({
    data: [
      {
        email: 'admin@ejemplo.com',
        nombre: 'Admin Principal',
        rol: 'admin',
        activo: true,
        registro_completado: true,
      },
      {
        email: 'pendiente@ejemplo.com',
        nombre: null,
        rol: 'editor',
        activo: true,
        registro_completado: false,
      },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useUsuariosAccesoEstadoQuery: () => ({
    data: [
      {
        email: 'admin@ejemplo.com',
        verificado: true,
        registro_completado: true,
        last_sign_in_at: '2026-12-01T10:00:00Z',
      },
      {
        email: 'pendiente@ejemplo.com',
        verificado: false,
        registro_completado: false,
        last_sign_in_at: null,
      },
    ],
    refetch: vi.fn(),
  }),
  useUsuariosBloqueosQuery: () => ({
    data: [],
    refetch: vi.fn(),
  }),
}))

describe('Usuarios - validación de invitación y estado de registro', () => {
  const lista = [
    { email: 'admin@ejemplo.com', rol: 'admin', activo: true, registro_completado: true },
    { email: 'editor@ejemplo.com', rol: 'editor', activo: true, registro_completado: true },
    { email: 'baja@ejemplo.com', rol: 'editor', activo: false, registro_completado: true },
  ]
  const currentUser = { email: 'admin@ejemplo.com' }

  it('bloquea invitar el propio correo del administrador actual', () => {
    const msg = validateInviteEmail('  Admin@Ejemplo.com ', lista, currentUser)
    expect(msg).toContain('tu propia cuenta')
  })

  it('bloquea invitar un correo ya registrado activo o inactivo con mensaje claro', () => {
    expect(validateInviteEmail('editor@ejemplo.com', lista, currentUser)).toContain(
      'ya está registrado y activo'
    )
    expect(validateInviteEmail('baja@ejemplo.com', lista, currentUser)).toContain(
      'Reactívalo directamente'
    )
  })

  it('permite invitar un correo nuevo que no está en la lista', () => {
    expect(validateInviteEmail('nuevo@ejemplo.com', lista, currentUser)).toBeNull()
  })

  it('traduce errores del trigger de último administrador o duplicado a un mensaje claro', () => {
    expect(
      resolveInviteErrorMessage({
        error: 'No se puede desactivar, degradar ni eliminar al último administrador activo.',
      })
    ).toBe('Este correo ya está en la lista de usuarios autorizados.')
    expect(resolveInviteErrorMessage({ code: '23505' })).toBe(
      'Este correo ya está en la lista de usuarios autorizados.'
    )
  })

  it('distingue cuentas Inactivo, Pendiente (sin enlace abierto / sin completar) y Activo', () => {
    expect(
      resolveEstadoCuentaUsuario({ activo: false, registro_completado: false }).status
    ).toBe('inactivo')

    const sinAbrir = resolveEstadoCuentaUsuario(
      { activo: true, registro_completado: false },
      { verificado: false, email_confirmed_at: null, last_sign_in_at: null }
    )
    expect(sinAbrir.status).toBe('pendiente')
    expect(sinAbrir.label).toBe('Pendiente')
    expect(sinAbrir.detail).toContain('Sin primer acceso')

    const sinCompletar = resolveEstadoCuentaUsuario(
      { activo: true, registro_completado: false },
      { verificado: true, email_confirmed_at: '2026-12-06T12:00:00Z' }
    )
    expect(sinCompletar.status).toBe('pendiente')
    expect(sinCompletar.detail).toContain('Falta completar registro')

    const activo = resolveEstadoCuentaUsuario(
      { activo: true, registro_completado: true },
      { verificado: true, registro_completado: true, last_sign_in_at: '2026-12-06T12:05:00Z' }
    )
    expect(activo.status).toBe('activo')
    expect(activo.label).toBe('Activo')
  })

  it('renderiza selector de rol inicial sin campo de nombre visible y muestra cuentas pendientes', () => {
    const html = renderToString(<Usuarios currentUser={currentUser} currentRol="admin" />)
    const plain = html.replace(/<!--[\s\S]*?-->/g, '')
    expect(plain).toContain('Invitar Nuevo Usuario')
    expect(plain).toContain('autoComplete="off"')
    expect(plain).toContain('Rol inicial')
    expect(plain).not.toContain('Nombre visible')
    expect(plain).toContain('Pendiente de registro')
    expect(plain).toContain('1 activas · 1 pendientes · 0 inactivas')
  })
})
