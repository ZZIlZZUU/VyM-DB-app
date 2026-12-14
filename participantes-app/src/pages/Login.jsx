import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  createAttemptThrottle,
  registrarEventoSeguridad,
  consultarEstadoSeguridadAuth,
  registrarFalloSeguridadAuth,
  registrarExitoSeguridadAuth,
  formatLockoutRemaining,
  formatearMensajeBloqueo,
} from '../lib/seguridad'
import MfaChallengeCard from '../components/MfaChallengeCard'
import { AuthBrandHeader } from '../components/AppLogo'

function readInitialRecoveryParams() {
  if (typeof window === 'undefined') return { email: '', recoverMode: false }
  try {
    const params = new URLSearchParams(window.location.search || '')
    const rawEmail = (params.get('email') || '').trim().toLowerCase()
    const recoverMode = params.get('recover') === '1'
    return { email: rawEmail, recoverMode }
  } catch {
    return { email: '', recoverMode: false }
  }
}

export default function Login() {
  const initialRecovery = useMemo(() => readInitialRecoveryParams(), [])
  const [email, setEmail] = useState(initialRecovery.email)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetMessage, setResetMessage] = useState(
    initialRecovery.recoverMode
      ? 'Usa el botón "Enviar enlace de recuperación" para cambiar tu contraseña o desbloquear tu cuenta.'
      : ''
  )
  const [resetLoading, setResetLoading] = useState(false)
  const [resetCooldown, setResetCooldown] = useState(0)
  const [lockSeconds, setLockSeconds] = useState(0)
  const [accountLocked, setAccountLocked] = useState(false)

  // Paso 2FA (TOTP) tras autenticación primaria
  const [mfaChallenge, setMfaChallenge] = useState(null) // { factorId, email }
  const [totpCode, setTotpCode] = useState('')
  const [verifyingMfa, setVerifyingMfa] = useState(false)

  const navigate = useNavigate()

  const loginThrottle = useMemo(() => createAttemptThrottle('vym_login_throttle'), [])

  useEffect(() => {
    const localStatus = loginThrottle.getStatus()
    if (localStatus.accountLocked) {
      setAccountLocked(true)
      setError(formatearMensajeBloqueo(localStatus))
    } else if (localStatus.locked && localStatus.remainingSeconds > 0) {
      setLockSeconds(localStatus.remainingSeconds)
      setError(formatearMensajeBloqueo(localStatus))
    }
  }, [loginThrottle])

  useEffect(() => {
    let ignore = false
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (ignore || !session?.user?.email) return
      const cleanEmail = session.user.email.trim().toLowerCase()
      const { data } = await supabase
        .from('usuarios_autorizados')
        .select('*')
        .ilike('email', cleanEmail)
        .single()

      if (ignore || !data?.activo) return

      if (data.registro_completado === false) {
        navigate('/completar-registro', { replace: true })
        return
      }

      const { data: aal } = await supabase.auth.mfa
        .getAuthenticatorAssuranceLevel()
        .catch(() => ({ data: null }))

      if (ignore) return
      if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
        const { data: factors } = await supabase.auth.mfa.listFactors().catch(() => ({ data: null }))
        const totp = factors?.totp?.find((f) => f.status === 'verified')
        if (totp && !ignore) {
          setMfaChallenge({ factorId: totp.id, email: cleanEmail })
          return
        }
      }

      navigate('/', { replace: true })
    })
    return () => {
      ignore = true
    }
  }, [navigate])

  useEffect(() => {
    if (lockSeconds <= 0 && resetCooldown <= 0) return undefined
    const id = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0))
      setResetCooldown((s) => (s > 1 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(id)
  }, [lockSeconds, resetCooldown])

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setResetMessage('')

    const emailClean = email.trim().toLowerCase()
    if (!emailClean) return

    const localLock = loginThrottle.getStatus()
    if (localLock.accountLocked) {
      setAccountLocked(true)
      setError(formatearMensajeBloqueo(localLock))
      return
    }
    if (localLock.locked) {
      setLockSeconds(localLock.remainingSeconds)
      setError(formatearMensajeBloqueo(localLock))
      return
    }

    setLoading(true)

    // Comprobar estado real de bloqueos en servidor (evita evasión por incógnito/storage)
    const serverPreStatus = await consultarEstadoSeguridadAuth({ email: emailClean })
    if (serverPreStatus) {
      const synced = loginThrottle.syncFromServer(serverPreStatus)
      if (synced.accountLocked) {
        setAccountLocked(true)
        setLockSeconds(0)
        setError(formatearMensajeBloqueo(synced))
        setLoading(false)
        return
      }
      if (synced.locked) {
        setAccountLocked(false)
        setLockSeconds(synced.remainingSeconds)
        setError(formatearMensajeBloqueo(synced))
        setLoading(false)
        return
      }
    }

    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: emailClean,
      password,
    })

    if (authErr) {
      const serverAfterFail = await registrarFalloSeguridadAuth({
        email: emailClean,
        origin: 'login',
      })
      const nextStatus = serverAfterFail
        ? loginThrottle.syncFromServer(serverAfterFail)
        : loginThrottle.recordFailure()

      if (nextStatus.accountLocked) {
        setAccountLocked(true)
        setLockSeconds(0)
        setError(formatearMensajeBloqueo(nextStatus))
      } else if (nextStatus.locked) {
        setAccountLocked(false)
        setLockSeconds(nextStatus.remainingSeconds)
        setError(formatearMensajeBloqueo(nextStatus))
      } else {
        setError('Correo o contraseña incorrectos.')
      }
      setLoading(false)
      return
    }

    // Verificar con servidor si la cuenta estaba bloqueada y limpiar contadores si no lo está
    const accessToken = authData?.session?.access_token || ''
    const successRes = await registrarExitoSeguridadAuth({ accessToken })
    if (successRes?.accountLocked) {
      await supabase.auth.signOut().catch(() => {})
      const synced = loginThrottle.syncFromServer(successRes)
      setAccountLocked(true)
      setLockSeconds(0)
      setError(formatearMensajeBloqueo(synced))
      setLoading(false)
      return
    }

    // Verificar si está activo en usuarios_autorizados
    const { data } = await supabase
      .from('usuarios_autorizados')
      .select('activo')
      .ilike('email', emailClean)
      .single()

    if (!data?.activo) {
      await supabase.auth.signOut()
      setError('Tu cuenta no tiene acceso autorizado. Contacta al administrador.')
      setLoading(false)
      return
    }

    loginThrottle.reset()
    setAccountLocked(false)
    setLockSeconds(0)

    // Comprobar si la cuenta requiere desafío 2FA (AAL2)
    const { data: aal } = await supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .catch(() => ({ data: null }))

    if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
      const { data: factors } = await supabase.auth.mfa.listFactors().catch(() => ({ data: null }))
      const totp = factors?.totp?.find((f) => f.status === 'verified')
      if (totp) {
        setMfaChallenge({ factorId: totp.id, email: emailClean })
        setTotpCode('')
        setLoading(false)
        return
      }
    }

    await registrarEventoSeguridad(supabase, { tipo: 'LOGIN_OK' })
    navigate('/')
  }

  async function handleVerifyMfa(e) {
    e.preventDefault()
    if (!mfaChallenge?.factorId) return
    const lock = loginThrottle.getStatus()
    if (lock.accountLocked) {
      await supabase.auth.signOut().catch(() => {})
      setMfaChallenge(null)
      setAccountLocked(true)
      setError(formatearMensajeBloqueo(lock))
      return
    }
    if (lock.locked) {
      setLockSeconds(lock.remainingSeconds)
      setError(formatearMensajeBloqueo(lock))
      return
    }

    const cleanCode = totpCode.replace(/\s+/g, '').trim()
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Ingresa el código de 6 dígitos de tu aplicación autenticadora.')
      return
    }

    setError('')
    setVerifyingMfa(true)
    const {
      data: { session: currentSession },
    } = await supabase.auth.getSession()

    const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
      factorId: mfaChallenge.factorId,
      code: cleanCode,
    })

    if (verifyErr) {
      const serverAfterFail = await registrarFalloSeguridadAuth({
        email: mfaChallenge.email,
        origin: 'login_mfa',
        accessToken: currentSession?.access_token || '',
      })
      const nextStatus = serverAfterFail
        ? loginThrottle.syncFromServer(serverAfterFail)
        : loginThrottle.recordFailure()

      if (nextStatus.accountLocked) {
        await supabase.auth.signOut().catch(() => {})
        setMfaChallenge(null)
        setTotpCode('')
        setPassword('')
        setAccountLocked(true)
        setLockSeconds(0)
        setError(formatearMensajeBloqueo(nextStatus))
      } else if (nextStatus.locked) {
        setLockSeconds(nextStatus.remainingSeconds)
        setError(formatearMensajeBloqueo(nextStatus))
      } else {
        setError('Código de verificación inválido o expirado.')
      }
      setVerifyingMfa(false)
      return
    }

    loginThrottle.reset()
    setAccountLocked(false)
    setLockSeconds(0)
    await registrarExitoSeguridadAuth({ accessToken: currentSession?.access_token || '' })
    await registrarEventoSeguridad(supabase, { tipo: 'MFA_CHALLENGE_OK' })
    await registrarEventoSeguridad(supabase, { tipo: 'LOGIN_OK' })
    navigate('/')
  }

  async function handleCancelMfa() {
    await supabase.auth.signOut()
    setMfaChallenge(null)
    setTotpCode('')
    setPassword('')
    setError('')
  }

  async function handleResetPassword() {
    if (resetCooldown > 0) return
    const emailClean = email.trim().toLowerCase()
    if (!emailClean) {
      setError('Ingresa tu correo electrónico para restablecer o definir tu contraseña.')
      return
    }
    setError('')
    setResetMessage('')
    setResetLoading(true)

    const redirectUrl = `${window.location.origin}/set-password`
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(emailClean, {
      redirectTo: redirectUrl,
    })

    if (resetErr) {
      setError('No se pudo procesar la solicitud en este momento. Intenta de nuevo en unos minutos.')
    } else {
      setResetCooldown(60)
      setResetMessage(
        'Si el correo está autorizado, recibirás un enlace para definir o restablecer tu contraseña.'
      )
    }
    setResetLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg px-4">
      <div className={`w-full ${mfaChallenge ? 'max-w-md' : 'max-w-sm'}`}>
        {/* Header */}
        <AuthBrandHeader subtitle="Programa semanal y participantes" />

        {/* Card */}
        <div className="bg-surface border border-border rounded-xl p-7">
          {mfaChallenge ? (
            <MfaChallengeCard
              email={mfaChallenge.email}
              code={totpCode}
              onChangeCode={setTotpCode}
              onSubmit={handleVerifyMfa}
              onCancel={handleCancelMfa}
              loading={verifyingMfa}
              lockSeconds={lockSeconds}
              accountLocked={accountLocked}
              error={error}
            />
          ) : (
            <>
              <div className="text-sm font-medium text-text1 mb-5">Iniciar sesión</div>

              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="font-mono text-xs text-text3 uppercase tracking-wider">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (accountLocked) setAccountLocked(false)
                    }}
                    required
                    autoComplete="email"
                    placeholder="correo@ejemplo.com"
                    className="px-3 py-2 border border-border2 rounded-lg text-sm bg-surface text-text1 outline-none focus:border-accent"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-mono text-xs text-text3 uppercase tracking-wider">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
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

                {error && (
                  <div className="text-xs text-danger bg-danger-bg border border-danger/30 rounded-lg px-3 py-2.5 space-y-2">
                    <div className="flex items-start gap-2">
                      {accountLocked && <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />}
                      <span className="leading-relaxed">{error}</span>
                    </div>
                    {accountLocked && (
                      <button
                        type="button"
                        onClick={handleResetPassword}
                        disabled={resetLoading || resetCooldown > 0}
                        className="w-full py-1.5 px-2.5 rounded-md bg-danger text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {resetLoading
                          ? 'Enviando enlace de recuperación...'
                          : resetCooldown > 0
                          ? `Enlace enviado (reintentar en ${resetCooldown}s)`
                          : 'Enviar enlace de recuperación para desbloquear'}
                      </button>
                    )}
                  </div>
                )}

                {resetMessage && (
                  <div className="text-xs text-accent bg-accent-bg border border-accent/30 rounded-lg px-3 py-2">
                    {resetMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || lockSeconds > 0 || accountLocked}
                  className="mt-1 bg-accent text-white text-sm font-medium py-2 rounded-lg hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading
                    ? 'Verificando...'
                    : accountLocked
                    ? 'Cuenta bloqueada por seguridad'
                    : lockSeconds > 0
                    ? `En espera (${formatLockoutRemaining(lockSeconds)})`
                    : 'Entrar'}
                </button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    disabled={resetLoading || resetCooldown > 0}
                    className="text-xs text-text3 hover:text-accent underline transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {resetLoading
                      ? 'Enviando correo...'
                      : resetCooldown > 0
                      ? `Reintentar en ${resetCooldown}s`
                      : initialRecovery.recoverMode
                      ? 'Enviar enlace de recuperación'
                      : '¿Olvidaste tu contraseña?'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        <div className="text-center mt-5 text-xs text-text3">Acceso solo por invitación</div>
      </div>
    </div>
  )
}
