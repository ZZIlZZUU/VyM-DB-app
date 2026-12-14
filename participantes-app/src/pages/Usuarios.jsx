import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  UserPlus,
  Users,
  Shield,
  ShieldCheck,
  Edit2,
  Trash2,
  Check,
  X,
  Mail,
  AlertCircle,
  Info,
  Unlock,
  KeyRound,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { desbloquearCuentaAdmin } from '../lib/seguridad'
import {
  validateInviteEmail,
  resolveInviteErrorMessage,
  resolveEstadoCuentaUsuario,
} from '../lib/usuariosInvite'
import {
  useUsuariosQuery,
  useUsuariosAccesoEstadoQuery,
  useUsuariosBloqueosQuery,
} from '../core/queries/useAppQueries'
import { invalidateAppQueries, QUERY_KEYS } from '../core/queryClient'
import { useToast } from '../hooks/useToast'
import { useConfirm } from '../hooks/useConfirm'
import Toast from '../components/Toast'
import { SkeletonList } from '../components/Skeleton'
import ConfirmDialog from '../components/ConfirmDialog'

import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { EmptyState } from '../components/ui/EmptyState'

function getSupabaseFunctionsBaseUrl() {
  return String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
}

export default function Usuarios({ currentUser: propUser, currentRol: propRol }) {
  const [fetchedUser, setFetchedUser] = useState(null)
  const [rolOverride, setRolOverride] = useState(null)
  const currentUser = propUser || fetchedUser
  const currentRol = rolOverride ?? propRol ?? 'editor'
  const [email, setEmail] = useState('')
  const [rolInv, setRolInv] = useState('editor')
  const [inviting, setInviting] = useState(false)

  const [editingEmail, setEditingEmail] = useState(null)
  const [editNombre, setEditNombre] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [busyEmail, setBusyEmail] = useState(null)

  const { toast, showToast, success, error } = useToast()
  const { confirm, confirmProps } = useConfirm()

  const {
    data: usuarios = [],
    isLoading: loading,
    error: queryError,
    refetch,
  } = useUsuariosQuery()

  const {
    data: estadosAcceso = [],
    refetch: refetchEstados,
  } = useUsuariosAccesoEstadoQuery({ enabled: currentRol === 'admin' })

  const {
    data: bloqueosSeguridad = [],
    refetch: refetchBloqueos,
  } = useUsuariosBloqueosQuery({ enabled: currentRol === 'admin' })

  const estadoByEmail = useMemo(() => {
    const map = new Map()
    for (const item of estadosAcceso) {
      if (!item?.email) continue
      map.set(String(item.email).trim().toLowerCase(), item)
    }
    return map
  }, [estadosAcceso])

  const bloqueoByEmail = useMemo(() => {
    const map = new Map()
    for (const item of bloqueosSeguridad) {
      if (!item?.email) continue
      map.set(String(item.email).trim().toLowerCase(), item)
    }
    return map
  }, [bloqueosSeguridad])

  const conteosEstado = useMemo(() => {
    let activas = 0
    let pendientes = 0
    let inactivas = 0
    for (const u of usuarios) {
      const authEstado = estadoByEmail.get(String(u.email || '').trim().toLowerCase()) || null
      const { status } = resolveEstadoCuentaUsuario(u, authEstado)
      if (status === 'inactivo') inactivas++
      else if (status === 'pendiente') pendientes++
      else activas++
    }
    return { activas, pendientes, inactivas }
  }, [usuarios, estadoByEmail])

  const fetchError = queryError?.message || null

  const fetchUsuarios = useCallback(() => {
    invalidateAppQueries([
      QUERY_KEYS.usuarios,
      ['usuarios_estado_acceso'],
      ['usuarios_bloqueos_seguridad'],
    ])
    refetch()
    refetchEstados()
    refetchBloqueos()
  }, [refetch, refetchEstados, refetchBloqueos])

  useEffect(() => {
    if (propUser) return undefined
    let ignore = false
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (ignore || !user) return
      setFetchedUser(user)
      supabase
        .from('usuarios_autorizados')
        .select('rol')
        .ilike('email', user.email)
        .single()
        .then(({ data }) => {
          if (!ignore && data?.rol) setRolOverride(data.rol)
        })
    })
    return () => {
      ignore = true
    }
  }, [propUser])

  const handleInvite = async e => {
    if (e) e.preventDefault()
    if (currentRol !== 'admin') {
      error('Solo los administradores pueden invitar nuevos usuarios.')
      return
    }
    const emailTrimmed = email.trim().toLowerCase()
    if (!emailTrimmed) return

    const validationError = validateInviteEmail(emailTrimmed, usuarios, currentUser)
    if (validationError) {
      error(validationError)
      return
    }

    const baseUrl = getSupabaseFunctionsBaseUrl()
    if (!baseUrl) {
      error('No está configurada la URL del proyecto Supabase.')
      return
    }

    setInviting(true)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const redirectTo = `${window.location.origin}/completar-registro`
      const res = await fetch(`${baseUrl}/functions/v1/invite-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token || ''}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          email: emailTrimmed,
          rol: rolInv,
          redirectTo,
        }),
      })

      const result = await res.json().catch(() => ({}))

      if (!res.ok) {
        error(resolveInviteErrorMessage(result))
        return
      }

      // Compatibilidad si la Edge Function remota aún inserta con rol 'editor' por defecto
      if (rolInv !== 'editor' && result?.rol !== rolInv) {
        const { error: rolErr } = await supabase
          .from('usuarios_autorizados')
          .update({ rol: rolInv })
          .ilike('email', emailTrimmed)

        if (rolErr) {
          showToast(
            `Invitación enviada a ${emailTrimmed}, pero no se pudo asignar el rol "${rolInv}".`,
            'warning'
          )
        } else {
          success(`Invitación enviada a ${emailTrimmed} como Administrador`)
        }
      } else {
        success(
          `Invitación enviada a ${emailTrimmed} como ${rolInv === 'admin' ? 'Administrador' : 'Editor'}`
        )
      }

      setEmail('')
      setRolInv('editor')
      fetchUsuarios()
    } catch (err) {
      console.error(err)
      error('Error de conexión al enviar la invitación.')
    } finally {
      setInviting(false)
    }
  }

  async function handleRoleChange(u, newRol) {
    if (currentRol !== 'admin') {
      error('Solo los administradores pueden modificar roles.')
      return
    }
    if (u.rol === newRol || busyEmail === u.email) return

    const isSelf = u.email?.toLowerCase() === currentUser?.email?.toLowerCase()
    if (isSelf && newRol !== 'admin') {
      const otrosAdmins = usuarios.filter(
        x =>
          x.rol === 'admin' &&
          x.activo &&
          x.email?.toLowerCase() !== u.email?.toLowerCase()
      )
      if (otrosAdmins.length === 0) {
        error(
          'No puedes remover tu rol de administrador porque eres el único administrador activo.'
        )
        return
      }
      const ok = await confirm({
        title: '¿Remover tus privilegios de administrador?',
        message: 'Perderás el acceso a la administración de usuarios inmediatamente.',
        danger: true,
      })
      if (!ok) return
    }

    setBusyEmail(u.email)
    try {
      const { error: updateError } = await supabase
        .from('usuarios_autorizados')
        .update({ rol: newRol })
        .eq('email', u.email)

      if (updateError) {
        error(updateError.message || 'Error al cambiar rol')
      } else {
        success(`Rol de ${u.email} actualizado a "${newRol}"`)
        if (isSelf) setRolOverride(newRol)
        fetchUsuarios()
      }
    } finally {
      setBusyEmail(null)
    }
  }

  async function handleSaveNombre(u) {
    if (savingName) return
    setSavingName(true)
    const { error: updateError } = await supabase
      .from('usuarios_autorizados')
      .update({ nombre: editNombre.trim() })
      .eq('email', u.email)

    setSavingName(false)
    if (updateError) {
      error(updateError.message || 'Error al guardar el nombre')
    } else {
      success(`Nombre de ${u.email} actualizado`)
      setEditingEmail(null)
      fetchUsuarios()
    }
  }

  async function toggleActivo(u) {
    if (currentRol !== 'admin') {
      error('Solo los administradores pueden cambiar el estado de las cuentas.')
      return
    }
    if (busyEmail === u.email) return
    const isSelf = u.email?.toLowerCase() === currentUser?.email?.toLowerCase()
    if (isSelf) {
      error('No puedes desactivar tu propia cuenta.')
      return
    }

    const ok = await confirm({
      title: u.activo ? `¿Desactivar a ${u.email}?` : `¿Activar a ${u.email}?`,
      message: u.activo
        ? 'El usuario perderá el acceso a la aplicación.'
        : 'El usuario recuperará el acceso a la aplicación.',
      danger: u.activo,
    })
    if (!ok) return

    setBusyEmail(u.email)
    try {
      const { error: updateError } = await supabase
        .from('usuarios_autorizados')
        .update({ activo: !u.activo })
        .eq('email', u.email)

      if (updateError) {
        error(updateError.message || 'Error al actualizar usuario')
      } else {
        showToast(
          u.activo ? 'Usuario desactivado' : 'Usuario activado',
          u.activo ? 'warning' : 'success'
        )
        fetchUsuarios()
      }
    } finally {
      setBusyEmail(null)
    }
  }

  async function handleDeleteUsuario(u) {
    if (currentRol !== 'admin') {
      error('Solo los administradores pueden eliminar usuarios.')
      return
    }
    if (busyEmail === u.email) return
    const isSelf = u.email?.toLowerCase() === currentUser?.email?.toLowerCase()
    if (isSelf) {
      error('No puedes eliminar tu propia cuenta.')
      return
    }

    const baseUrl = getSupabaseFunctionsBaseUrl()
    if (!baseUrl) {
      error('No está configurada la URL del proyecto Supabase.')
      return
    }

    const ok = await confirm({
      title: `¿Eliminar permanentemente a ${u.email}?`,
      message:
        'Esta acción no se puede deshacer. Se eliminará la cuenta de autenticación y todos los accesos. Los registros de participación no se ven afectados.',
      danger: true,
    })
    if (!ok) return

    setBusyEmail(u.email)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const res = await fetch(`${baseUrl}/functions/v1/delete-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token || ''}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ emailToDelete: u.email }),
      })

      const result = await res.json().catch(() => ({}))

      if (!res.ok) {
        error(result.error || 'Error al eliminar el usuario.')
        return
      }

      success(`Usuario ${u.email} eliminado permanentemente.`)
      fetchUsuarios()
    } catch (err) {
      console.error(err)
      error('Error de conexión al eliminar el usuario.')
    } finally {
      setBusyEmail(null)
    }
  }

  const handleAdminUnlock = async (u, { resetMfa = false } = {}) => {
    if (currentRol !== 'admin') return
    const ok = await confirm({
      title: resetMfa
        ? `¿Restablecer 2FA y desbloquear a ${u.email}?`
        : `¿Desbloquear acceso de ${u.email}?`,
      message: resetMfa
        ? 'Se eliminará la verificación en dos pasos (2FA) actual de esta cuenta y se limpiarán sus bloqueos por intentos fallidos para que el usuario pueda volver a iniciar sesión y configurar un nuevo autenticador.'
        : 'Se limpiará el bloqueo por intentos fallidos y se notificará al usuario por correo para que pueda volver a iniciar sesión.',
      danger: resetMfa,
    })
    if (!ok) return

    setBusyEmail(u.email)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const res = await desbloquearCuentaAdmin({
        targetEmail: u.email,
        resetMfa,
        accessToken: session?.access_token || '',
      })

      if (!res?.ok) {
        error(res?.error || 'No se pudo completar el restablecimiento de seguridad.')
        return
      }

      success(
        resetMfa
          ? `2FA restablecido y acceso liberado para ${u.email}.`
          : `Acceso desbloqueado para ${u.email}.`
      )
      fetchUsuarios()
    } catch (err) {
      console.error(err)
      error('Error de conexión al restablecer el acceso.')
    } finally {
      setBusyEmail(null)
    }
  }

  if (currentRol !== 'admin') {
    return (
      <div className="py-20 px-4 text-center max-w-md mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-danger-bg text-danger flex items-center justify-center text-xl mx-auto mb-4 border border-danger/25">
          <Shield className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-text1">Acceso restringido</h2>
        <p className="text-xs text-text3 mt-1.5 leading-relaxed">
          Solo las cuentas con rol de Administrador pueden visualizar o gestionar los usuarios y
          permisos del sistema.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-10">
      <Toast toast={toast} />
      <ConfirmDialog {...confirmProps} />

      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl font-medium tracking-tight text-text1">
              Usuarios y Accesos
            </h1>
            <Badge variant="neutral" size="sm">
              {usuarios.length} autorizados
            </Badge>
          </div>
          <p className="text-xs text-text2 mt-0.5">
            Administración de permisos, roles de acceso y credenciales del equipo.
          </p>
        </div>

        {currentUser && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface border border-border text-xs shadow-2xs self-start sm:self-auto">
            <span className="text-text3 text-[11px]">Tu sesión:</span>
            <span className="font-medium text-text1 truncate max-w-[180px]">
              {currentUser.email}
            </span>
            <Badge variant={currentRol === 'admin' ? 'purple' : 'info'} size="xs">
              {currentRol.toUpperCase()}
            </Badge>
          </div>
        )}
      </div>

      {/* ── GRID PRINCIPAL: INVITAR VS LISTA ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* COLUMNA 1: INVITAR NUEVO USUARIO */}
        <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-border/80">
            <UserPlus className="w-4 h-4 text-accent" />
            <h2 className="font-display text-base font-medium text-text1">
              Invitar Nuevo Usuario
            </h2>
          </div>

          <form onSubmit={handleInvite} autoComplete="off" className="space-y-3.5">
            <div>
              <label
                htmlFor="usr-invite-email"
                className="block text-xs font-medium text-text2 mb-1"
              >
                Correo electrónico *
              </label>
              <Input
                id="usr-invite-email"
                name="invite-email"
                type="email"
                required
                autoComplete="off"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="usuario@ejemplo.com"
                icon={Mail}
                size="md"
              />
            </div>

            <div>
              <label
                htmlFor="usr-invite-rol"
                className="block text-xs font-medium text-text2 mb-1"
              >
                Rol inicial *
              </label>
              <Select
                id="usr-invite-rol"
                value={rolInv}
                onChange={e => setRolInv(e.target.value)}
                size="md"
              >
                <option value="editor">Editor (operación general)</option>
                <option value="admin">Administrador (gestión total)</option>
              </Select>
            </div>

            <p className="text-[11px] text-text3 leading-relaxed">
              El usuario invitado recibirá un enlace para definir su propio nombre y contraseña al
              completar su registro.
            </p>

            <Button
              type="submit"
              variant="accent"
              size="md"
              loading={inviting}
              disabled={!email.trim() || inviting}
              className="w-full mt-1"
            >
              Enviar invitación
            </Button>
          </form>
        </div>

        {/* COLUMNA 2 Y 3: LISTA DE USUARIOS */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/80 flex-wrap">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-text3" />
              <h2 className="font-display text-base font-medium text-text1">
                Cuentas Autorizadas
              </h2>
            </div>
            <span className="text-xs font-mono text-text3">
              {conteosEstado.activas} activas
              {conteosEstado.pendientes > 0 ? ` · ${conteosEstado.pendientes} pendientes` : ''} ·{' '}
              {conteosEstado.inactivas} inactivas
            </span>
          </div>

          <div className="space-y-2">
            {fetchError ? (
              <div className="py-12 px-4 text-center flex flex-col items-center gap-3">
                <AlertCircle className="w-8 h-8 text-danger" />
                <p className="text-xs text-text3 font-mono">{fetchError}</p>
                <Button variant="outline" size="xs" onClick={fetchUsuarios}>
                  Reintentar
                </Button>
              </div>
            ) : loading ? (
              <SkeletonList rows={4} cols={2} />
            ) : usuarios.length === 0 ? (
              <div className="py-8">
                <EmptyState
                  icon={ShieldCheck}
                  title="Sin usuarios autorizados"
                  description="No hay cuentas en la lista blanca de acceso. Agrega un correo autorizado arriba para conceder acceso."
                />
              </div>
            ) : (
              usuarios.map(u => {
                const isEditing = editingEmail === u.email
                const isSelf =
                  u.email?.toLowerCase() === currentUser?.email?.toLowerCase()
                const isRowBusy = busyEmail === u.email
                const authEstado =
                  estadoByEmail.get(String(u.email || '').trim().toLowerCase()) || null
                const bloqueoEstado =
                  bloqueoByEmail.get(String(u.email || '').trim().toLowerCase()) || null
                const isAccountLocked = Boolean(bloqueoEstado?.cuenta_bloqueada)
                const isCoolingDown =
                  !isAccountLocked &&
                  bloqueoEstado?.bloqueado_hasta &&
                  Date.parse(bloqueoEstado.bloqueado_hasta) > Date.now()
                const hasMfa = Boolean(bloqueoEstado?.tiene_mfa)
                const estado = resolveEstadoCuentaUsuario(u, authEstado)
                const isPendiente = estado.status === 'pendiente'

                return (
                  <div
                    key={u.email}
                    className={`p-3.5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !u.activo
                        ? 'opacity-65 bg-surface-alt/50 border-border/70'
                        : 'bg-surface hover:bg-surface-alt/60 border-border'
                    }`}
                  >
                    {/* Avatar & User Info */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {u.avatar_url ? (
                        <img
                          src={u.avatar_url}
                          alt={u.nombre || u.email}
                          className="w-8 h-8 rounded-full object-cover shrink-0 border border-border"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-accent-muted-bg text-accent font-semibold flex items-center justify-center text-xs shrink-0 border border-accent-muted-border">
                          {(u.nombre || u.email).slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="text"
                              value={editNombre}
                              onChange={e => setEditNombre(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleSaveNombre(u)
                                } else if (e.key === 'Escape') {
                                  e.preventDefault()
                                  setEditingEmail(null)
                                }
                              }}
                              placeholder="Nombre visible"
                              size="sm"
                              aria-label="Editar nombre visible"
                              className="h-7 text-xs"
                              autoFocus
                            />
                            <Button
                              variant="accent"
                              size="iconXs"
                              loading={savingName}
                              onClick={() => handleSaveNombre(u)}
                              aria-label="Guardar nombre"
                              title="Guardar nombre"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="iconXs"
                              onClick={() => setEditingEmail(null)}
                              aria-label="Cancelar edición"
                              title="Cancelar edición"
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs font-semibold truncate ${
                                !u.nombre && isPendiente ? 'text-text3 italic font-medium' : 'text-text1'
                              }`}
                            >
                              {u.nombre || (isPendiente ? 'Pendiente de registro' : u.email.split('@')[0])}
                            </span>
                            {isSelf && (
                              <span className="text-[10px] text-text3 font-mono">(Tú)</span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEmail(u.email)
                                setEditNombre(u.nombre || '')
                              }}
                              className="text-text3 hover:text-text1 p-1.5 -my-1 rounded-md hover:bg-surface-alt cursor-pointer transition-colors"
                              title="Editar nombre"
                              aria-label={`Editar nombre de ${u.email}`}
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                        <span className="text-[11px] text-text3 font-mono block truncate">
                          {u.email}
                        </span>
                        {isPendiente && (
                          <span className="text-[10px] text-amber block truncate mt-0.5">
                            {estado.detail}
                          </span>
                        )}
                        {isAccountLocked && (
                          <span className="text-[10px] text-danger block truncate mt-0.5">
                            Bloqueada por intentos fallidos
                            {bloqueoEstado?.ultima_ubicacion
                              ? ` · ${bloqueoEstado.ultima_ubicacion}`
                              : ''}
                            {bloqueoEstado?.ultima_ip ? ` (${bloqueoEstado.ultima_ip})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Roles & Controls */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto flex-wrap">
                      <div className="w-28">
                        <Select
                          value={u.rol || 'editor'}
                          onChange={e => handleRoleChange(u, e.target.value)}
                          size="xs"
                          disabled={isRowBusy}
                          aria-label={`Rol de ${u.email}`}
                        >
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                        </Select>
                      </div>

                      <Badge
                        variant={estado.badgeVariant}
                        size="xs"
                        dot={isPendiente}
                        title={estado.detail}
                      >
                        {estado.label}
                      </Badge>

                      {hasMfa && (
                        <Badge variant="success" size="xs" title="Verificación en dos pasos activa">
                          2FA
                        </Badge>
                      )}

                      {isAccountLocked && (
                        <Badge
                          variant="danger"
                          size="xs"
                          dot
                          title="Cuenta bloqueada tras superar el límite de intentos fallidos"
                        >
                          Bloqueada
                        </Badge>
                      )}

                      {(isAccountLocked || isCoolingDown) && (
                        <Button
                          variant="outline"
                          size="xs"
                          icon={Unlock}
                          disabled={isRowBusy}
                          onClick={() => handleAdminUnlock(u, { resetMfa: false })}
                          title="Quitar bloqueo de seguridad"
                        >
                          Desbloquear
                        </Button>
                      )}

                      {hasMfa && !isSelf && (
                        <Button
                          variant="outline"
                          size="xs"
                          icon={KeyRound}
                          disabled={isRowBusy}
                          onClick={() => handleAdminUnlock(u, { resetMfa: true })}
                          title="Restablecer 2FA si el usuario perdió acceso a su app autenticadora"
                        >
                          Reset 2FA
                        </Button>
                      )}

                      <Button
                        variant={u.activo ? 'outline' : 'secondary'}
                        size="xs"
                        loading={isRowBusy}
                        onClick={() => toggleActivo(u)}
                        disabled={isSelf || isRowBusy}
                        title={
                          isSelf
                            ? 'No puedes desactivar tu propia cuenta'
                            : u.activo
                              ? 'Desactivar acceso'
                              : 'Reactivar acceso'
                        }
                      >
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </Button>

                      {currentRol === 'admin' && !u.activo && !isSelf && (
                        <Button
                          variant="dangerGhost"
                          size="iconXs"
                          disabled={isRowBusy}
                          onClick={() => handleDeleteUsuario(u)}
                          title="Eliminar permanentemente"
                          aria-label={`Eliminar permanentemente a ${u.email}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-danger" />
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Guía breve de roles y eliminación segura */}
          <div className="flex items-start gap-2 p-3 rounded-xl bg-surface-alt/55 border border-border text-[11px] text-text2">
            <Info className="w-3.5 h-3.5 text-text3 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-medium text-text1">Admin</strong> gestiona usuarios,
              configuración y calendario de eventos;{' '}
              <strong className="font-medium text-text1">Editor</strong> opera programa, matriz y
              registros. Para eliminar una cuenta permanentemente, desactívala primero para
              habilitar el botón de eliminación.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
