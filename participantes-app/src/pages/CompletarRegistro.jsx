import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Check, Eye, EyeOff, ShieldBan, User } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { invalidateAppQueries, QUERY_KEYS } from '../core/queryClient'
import {
  evaluarFortalezaPassword,
  verificarPasswordFiltradaHIBP,
  registrarEventoSeguridad,
} from '../lib/seguridad'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'

const STRENGTH_BAR_COLORS = ['bg-danger', 'bg-danger', 'bg-amber', 'bg-blue', 'bg-accent']

function urlHasInviteParams() {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search || '')
  const hashStr = String(window.location.hash || '').replace(/^#/, '')
  const hashParams = new URLSearchParams(hashStr)
  return (
    params.get('type') === 'invite' ||
    hashParams.get('type') === 'invite'
  )
}

function getUrlAuthError() {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search || '')
  const hashParams = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''))
  return (
    params.get('error_description') ||
    hashParams.get('error_description') ||
    params.get('error') ||
    hashParams.get('error') ||
    null
  )
}

export default function CompletarRegistro() {
  const [nombre, setNombre] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const [userEmail, setUserEmail] = useState('')
  const [assignedRol, setAssignedRol] = useState('editor')
  const [authorizedState, setAuthorizedState] = useState('checking') // 'checking' | 'ok' | 'denied'
  const [hibpConfirmed, setHibpConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    let ignore = false

    const urlErr = getUrlAuthError()
    const timer = setTimeout(() => {
      if (!ignore) {
        if (urlErr) setError(urlErr)
        setTimedOut(true)
      }
    }, urlErr ? 0 : 5000)

    async function hydrateInvitedSession(session) {
      if (ignore || !session?.user?.email) return
      clearTimeout(timer)
      const cleanEmail = session.user.email.trim().toLowerCase()
      setUserEmail(cleanEmail)
      setReady(true)

      const { data: ua, error: uaErr } = await supabase
        .from('usuarios_autorizados')
        .select('*')
        .ilike('email', cleanEmail)
        .maybeSingle()

      if (ignore) return

      if (uaErr || !ua || ua.activo !== true) {
        setAuthorizedState('denied')
        return
      }

      if (ua.registro_completado === true && !urlHasInviteParams()) {
        navigate('/', { replace: true })
        return
      }

      setAssignedRol(ua.rol === 'admin' ? 'admin' : 'editor')
      if (ua.nombre) {
        setNombre(prev => prev || ua.nombre)
      }
      setAuthorizedState('ok')
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) hydrateInvitedSession(session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) hydrateInvitedSession(session)
    })

    return () => {
      ignore = true
      clearTimeout(timer)
      subscription.unsubscribe()
    }
  }, [navigate])

  const strength = useMemo(
    () => evaluarFortalezaPassword(password, { email: userEmail }),
    [password, userEmail]
  )

  async function handleCompleteRegistration(e) {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    const nombreClean = nombre.trim().replace(/\s+/g, ' ')
    if (nombreClean.length < 2) {
      setError('Ingresa tu nombre completo (mínimo 2 caracteres).')
      return
    }

    if (!strength.cumpleMinimo) {
      setError(strength.bloqueos[0] || 'La contraseña no cumple los requisitos de seguridad.')
      return
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setLoading(true)

    if (!hibpConfirmed) {
      const hibp = await verificarPasswordFiltradaHIBP(password)
      if (hibp.filtrada) {
        setHibpConfirmed(true)
        setError(
          `Esta contraseña apareció ${hibp.conteo.toLocaleString('es-MX')} veces en filtraciones conocidas. Cámbiala o vuelve a pulsar Completar registro si deseas usarla igual.`
        )
        setLoading(false)
        return
      }
    }

    // 1. Verificar que el usuario siga activo antes de finalizar
    const { data: uaCheck, error: uaCheckErr } = await supabase
      .from('usuarios_autorizados')
      .select('activo')
      .ilike('email', userEmail)
      .maybeSingle()

    if (uaCheckErr || !uaCheck?.activo) {
      setError('Tu invitación fue revocada o tu cuenta no está activa.')
      setLoading(false)
      return
    }

    // 2. Definir contraseña y metadatos de nombre en Supabase Auth
    const { error: updateAuthErr } = await supabase.auth.updateUser({
      password,
      data: { nombre: nombreClean, full_name: nombreClean },
    })

    if (updateAuthErr) {
      setError(updateAuthErr.message || 'No se pudo guardar tu contraseña.')
      setLoading(false)
      return
    }

    // 3. Guardar nombre definitivo y marcar registro_completado = true vía RPC (con fallback)
    const { error: rpcErr } = await supabase.rpc('completar_registro_invitado', {
      p_nombre: nombreClean,
    })

    if (rpcErr) {
      const isMissingRpc =
        rpcErr.code === '42883' ||
        rpcErr.code === 'PGRST202' ||
        String(rpcErr.message || '').toLowerCase().includes('completar_registro_invitado')

      if (isMissingRpc) {
        const { error: fallbackErr } = await supabase
          .from('usuarios_autorizados')
          .update({ nombre: nombreClean })
          .ilike('email', userEmail)

        if (fallbackErr) {
          setError(fallbackErr.message || 'No se pudo guardar tu nombre en la lista de acceso.')
          setLoading(false)
          return
        }
      } else {
        setError(rpcErr.message || 'No se pudo completar tu registro.')
        setLoading(false)
        return
      }
    }

    invalidateAppQueries([QUERY_KEYS.usuarios, QUERY_KEYS.userProfile])
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
    await registrarEventoSeguridad(supabase, {
      tipo: 'PASSWORD_CHANGED',
      detalle: { via: 'invite_onboarding', revocoOtrasSesiones: true },
    })

    setSuccessMsg('¡Registro completado! Redirigiendo a la aplicación...')
    setTimeout(() => {
      navigate('/', { replace: true })
    }, 1200)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg px-4 py-8">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-7">
          <div className="font-mono text-xs text-text3 tracking-widest uppercase mb-1">
            Invitación privada
          </div>
          <h1 className="text-xl font-medium text-text1">Participantes 2026</h1>
        </div>

        {/* Card */}
        <div className="bg-surface border border-border rounded-xl p-6 sm:p-7 shadow-2xs">
          <div className="mb-5">
            <h2 className="text-sm font-medium text-text1">Completa tu registro</h2>
            <p className="text-xs text-text3 mt-0.5">
              Define tu nombre visible y crea una contraseña para activar tu cuenta.
            </p>
          </div>

          {!ready ? (
            timedOut ? (
              <EmptyState
                icon={AlertTriangle}
                title="Enlace de invitación inválido o expirado"
                description={
                  error ||
                  'El enlace de invitación expiró o ya fue utilizado. Solicita al administrador que revise tu cuenta o reenvíe el acceso.'
                }
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="mt-2 w-full bg-accent text-white text-xs font-medium py-2 px-4 rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
                  >
                    Ir a Iniciar Sesión
                  </button>
                }
              />
            ) : (
              <div className="text-center py-6 text-sm text-text3 flex items-center justify-center gap-2">
                <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                Verificando invitación...
              </div>
            )
          ) : authorizedState === 'denied' ? (
            <EmptyState
              icon={ShieldBan}
              title="Acceso no autorizado"
              description="Esta invitación ya no se encuentra autorizada o la cuenta fue desactivada. Contacta al administrador."
              action={
                <button
                  type="button"
                  onClick={async () => {
                    await supabase.auth.signOut().catch(() => {})
                    navigate('/login', { replace: true })
                  }}
                  className="mt-2 w-full bg-accent text-white text-xs font-medium py-2 px-4 rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  Volver a Iniciar Sesión
                </button>
              }
            />
          ) : authorizedState === 'checking' ? (
            <div className="text-center py-6 text-sm text-text3 flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              Comprobando permisos de acceso...
            </div>
          ) : (
            <form onSubmit={handleCompleteRegistration} className="flex flex-col gap-4">
              {/* Resumen de cuenta invitada */}
              <div className="p-3 rounded-lg bg-surface-alt/60 border border-border flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-text3 uppercase block">
                    Cuenta invitada
                  </span>
                  <span className="font-mono text-text1 truncate block">{userEmail}</span>
                </div>
                <Badge variant={assignedRol === 'admin' ? 'purple' : 'info'} size="xs">
                  {assignedRol === 'admin' ? 'Admin' : 'Editor'}
                </Badge>
              </div>

              {/* Nombre completo */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="reg-nombre"
                  className="font-mono text-xs text-text3 uppercase tracking-wider"
                >
                  Nombre completo *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-text3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-nombre"
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="name"
                    autoFocus
                    placeholder="Ej. Carlos Martínez"
                    className="w-full pl-9 pr-3 py-2 border border-border2 rounded-lg text-sm bg-surface text-text1 outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Nueva contraseña */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="reg-password"
                  className="font-mono text-xs text-text3 uppercase tracking-wider"
                >
                  Contraseña *
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setHibpConfirmed(false)
                    }}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Mín. 8 caracteres (Aa + 0-9)"
                    className="w-full pl-3 pr-9 py-2 border border-border2 rounded-lg text-sm bg-surface text-text1 outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text3 hover:text-text1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {password.length > 0 && (
                <div className="p-2.5 rounded-lg bg-surface-alt/50 border border-border space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text3">Fortaleza</span>
                    <span className="font-mono font-semibold text-text1">{strength.label}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          strength.score >= step ? STRENGTH_BAR_COLORS[strength.score] : 'bg-surface'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="space-y-1">
                    {strength.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className={`flex items-center gap-1.5 text-[11px] ${
                          chk.met ? 'text-accent' : 'text-text3'
                        }`}
                      >
                        {chk.met ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : (
                          <span className="w-3 h-3 rounded-full border border-border2 inline-block shrink-0" />
                        )}
                        <span>{chk.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Confirmar contraseña */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="reg-confirm-password"
                  className="font-mono text-xs text-text3 uppercase tracking-wider"
                >
                  Confirmar contraseña *
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Repite tu contraseña"
                    className="w-full pl-3 pr-9 py-2 border border-border2 rounded-lg text-sm bg-surface text-text1 outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    tabIndex={-1}
                    aria-label={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text3 hover:text-text1 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="text-xs text-danger bg-danger-bg border border-danger/30 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="text-xs text-accent bg-accent-bg border border-accent/30 rounded-lg px-3 py-2">
                  {successMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !!successMsg}
                className="mt-1 bg-accent text-white text-sm font-medium py-2 rounded-lg hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                {loading ? 'Activando cuenta...' : 'Completar registro y entrar'}
              </button>
            </form>
          )}
        </div>

        <div className="text-center mt-5 text-xs text-text3">Acceso privado solo por invitación</div>
      </div>
    </div>
  )
}
