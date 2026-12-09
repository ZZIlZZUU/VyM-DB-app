/**
 * Valida antes de invocar la Edge Function si el correo ya existe en la lista blanca,
 * evitando que un upsert en `invite-user` dispare el trigger de protección de admins.
 */
export function validateInviteEmail(emailRaw, usuarios = [], currentUser = null) {
  const emailTrimmed = String(emailRaw || '').trim().toLowerCase()
  if (!emailTrimmed) return 'Ingresa un correo electrónico válido.'

  const existing = (usuarios || []).find(
    u => String(u?.email || '').trim().toLowerCase() === emailTrimmed
  )
  if (!existing) return null

  const currentEmail = String(currentUser?.email || '').trim().toLowerCase()
  if (currentEmail && emailTrimmed === currentEmail) {
    return 'Ese correo pertenece a tu propia cuenta y ya está autorizado.'
  }
  if (existing.activo) {
    return `El correo ${emailTrimmed} ya está registrado y activo en la lista de usuarios autorizados.`
  }
  return `El correo ${emailTrimmed} ya existe en la lista (inactivo). Reactívalo directamente con el botón "Activar".`
}

/**
 * Normaliza los mensajes de error devueltos por `invite-user` para evitar mensajes
 * confusos provenientes de triggers internos de base de datos.
 */
export function resolveInviteErrorMessage(result = {}) {
  const rawError = String(result?.error || '')
  if (
    result?.code === '23505' ||
    rawError.toLowerCase().includes('último administrador') ||
    rawError.toLowerCase().includes('already been registered')
  ) {
    return 'Este correo ya está en la lista de usuarios autorizados.'
  }
  return rawError || 'Error al invitar al usuario.'
}

/**
 * Resuelve el estado visual de acceso/verificación combinando `usuarios_autorizados`
 * con los metadatos devueltos por el RPC `obtener_estado_acceso_usuarios()`.
 */
export function resolveEstadoCuentaUsuario(usuario, authEstado = null) {
  if (!usuario?.activo) {
    return {
      status: 'inactivo',
      label: 'Inactivo',
      badgeVariant: 'neutral',
      detail: 'Acceso desactivado',
    }
  }

  const hasAuthMeta = Boolean(authEstado)
  const registroCompletado =
    usuario.registro_completado !== undefined
      ? Boolean(usuario.registro_completado)
      : hasAuthMeta
        ? Boolean(authEstado.registro_completado)
        : true

  const verificado = hasAuthMeta
    ? Boolean(authEstado.verificado || authEstado.email_confirmed_at || authEstado.last_sign_in_at)
    : registroCompletado

  if (!registroCompletado || (hasAuthMeta && !verificado)) {
    const abrioEnlace = Boolean(
      authEstado?.email_confirmed_at || authEstado?.last_sign_in_at || authEstado?.verificado
    )
    return {
      status: 'pendiente',
      label: 'Pendiente',
      badgeVariant: 'warning',
      detail: abrioEnlace
        ? 'Enlace abierto · Falta completar registro'
        : 'Invitación enviada · Sin primer acceso',
    }
  }

  return {
    status: 'activo',
    label: 'Activo',
    badgeVariant: 'success',
    detail: authEstado?.last_sign_in_at ? 'Cuenta verificada' : 'Cuenta activa',
  }
}
