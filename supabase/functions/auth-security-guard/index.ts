import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Escala híbrida progresiva contra fuerza bruta:
// Nivel 1: tras 4 intentos -> 5 min
// Nivel 2: tras 4 intentos -> 15 min
// Nivel 3: tras 3 intentos -> 30 min
// Nivel 4: tras 3 intentos -> 1 hora + correo de alerta con IP/ubicación
// Nivel 5: tras 2 intentos -> bloqueo total hasta recuperación + correo
const STAGES = [
  { level: 1, maxAttempts: 4, durationSeconds: 5 * 60, lockAccount: false },
  { level: 2, maxAttempts: 4, durationSeconds: 15 * 60, lockAccount: false },
  { level: 3, maxAttempts: 3, durationSeconds: 30 * 60, lockAccount: false },
  { level: 4, maxAttempts: 3, durationSeconds: 60 * 60, lockAccount: false },
  { level: 5, maxAttempts: 2, durationSeconds: 0, lockAccount: true },
] as const

const WINDOW_RESET_MS = 24 * 60 * 60 * 1000 // Reinicia progresión tras 24h sin intentos (si no está bloqueada)
const EMAIL_DEDUP_MS = 30 * 60 * 1000

const ORIGIN_LABELS: Record<string, string> = {
  login: 'Inicio de sesión (contraseña)',
  login_mfa: 'Verificación en 2 pasos (inicio de sesión)',
  protected_mfa: 'Verificación en 2 pasos (acceso protegido)',
  seguridad_password: 'Panel de Seguridad (cambio de contraseña)',
  seguridad_email: 'Panel de Seguridad (cambio de correo)',
  seguridad_mfa_enroll: 'Panel de Seguridad (activación 2FA)',
  seguridad_mfa_disable: 'Panel de Seguridad (desactivación 2FA)',
  seguridad_baja: 'Panel de Seguridad (baja de cuenta)',
}

interface LockRow {
  email: string
  intentos_en_nivel: number
  intentos_totales: number
  nivel_cooldown: number
  bloqueado_hasta: string | null
  cuenta_bloqueada: boolean
  bloqueada_en: string | null
  ultimo_intento_en: string | null
  alerta_1h_enviada_en: string | null
  alerta_bloqueo_enviada_en: string | null
  ultima_ip: string | null
  ultima_ubicacion: string | null
  ultimo_dispositivo: string | null
  ultimo_origen: string | null
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const clean = raw.trim().toLowerCase()
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean) ? clean : ''
}

function getNextStage(currentLevel: number) {
  const idx = Math.max(0, Math.min(STAGES.length - 1, currentLevel))
  return STAGES[idx]
}

function extractClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp

  const xff = req.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first
  }

  const realIp = req.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  return 'No disponible'
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip || ip === 'No disponible') return true
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) {
    return true
  }
  return false
}

async function resolveApproximateLocation(req: Request, ip: string): Promise<string> {
  const cfCity = req.headers.get('cf-ipcity')?.trim()
  const cfRegion = req.headers.get('cf-region')?.trim()
  const cfCountry = req.headers.get('cf-ipcountry')?.trim()
  if (cfCity || cfCountry) {
    const parts = [cfCity, cfRegion, cfCountry].filter(Boolean)
    if (parts.length > 0) return parts.join(', ')
  }

  if (isPrivateOrLocalIp(ip)) {
    return 'Red local / no determinable'
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2000)
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?lang=es`, {
      signal: controller.signal,
    })
    if (res.ok) {
      const data = await res.json().catch(() => null)
      if (data && data.success !== false) {
        const parts = [data.city, data.region, data.country].filter(
          (v: unknown) => typeof v === 'string' && v.trim().length > 0
        )
        if (parts.length > 0) {
          return parts.join(', ')
        }
      }
    }
  } catch {
    // Fallback silencioso si el proveedor geo tarda o falla
  } finally {
    clearTimeout(timer)
  }

  return 'Ubicación no determinable'
}

function formatDateTimeEs(date: Date): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'America/Mexico_City',
    }).format(date) + ' (hora CDMX)'
  } catch {
    return date.toISOString()
  }
}

function buildSecurityEmailHtml({
  kind,
  email,
  ip,
  location,
  device,
  originLabel,
  timestampLabel,
  recoveryUrl,
  adminEmail,
  resetMfa,
}: {
  kind: 'alert_1h' | 'account_locked' | 'admin_unlocked'
  email: string
  ip?: string
  location?: string
  device?: string
  originLabel?: string
  timestampLabel: string
  recoveryUrl: string
  adminEmail?: string
  resetMfa?: boolean
}) {
  const isLocked = kind === 'account_locked'
  const isAdminUnlock = kind === 'admin_unlocked'

  const badgeBg = isLocked ? '#FEF2F2' : isAdminUnlock ? '#ECFDF5' : '#FFFBEB'
  const badgeBorder = isLocked ? '#FECACA' : isAdminUnlock ? '#A7F3D0' : '#FDE68A'
  const badgeColor = isLocked ? '#B91C1C' : isAdminUnlock ? '#047857' : '#B45309'
  const badgeText = isLocked
    ? 'Cuenta bloqueada por seguridad'
    : isAdminUnlock
      ? 'Acceso restablecido'
      : 'Alerta de intentos fallidos (enfriamiento de 1 hora)'

  const title = isLocked
    ? 'Bloqueamos temporalmente tu cuenta para protegerla'
    : isAdminUnlock
      ? 'Tu acceso en VyM Desk fue restablecido'
      : '¿Fuiste tú quien intentó iniciar sesión?'

  const intro = isLocked
    ? `Se superó el límite de intentos fallidos en la cuenta <strong style="color:#1F1B16;">${escapeHtml(email)}</strong> después del enfriamiento de 1 hora. Como medida preventiva, bloqueamos el inicio de sesión hasta que recuperes tu contraseña.`
    : isAdminUnlock
      ? `Un administrador (${escapeHtml(adminEmail || 'equipo de administración')}) restableció el acceso de tu cuenta <strong style="color:#1F1B16;">${escapeHtml(email)}</strong>${resetMfa ? ' y reinició tu verificación en dos pasos (2FA) para que puedas volver a ingresar y configurarla de nuevo' : ''}.`
      : `Detectamos múltiples intentos fallidos consecutivos para acceder a <strong style="color:#1F1B16;">${escapeHtml(email)}</strong>, activando un enfriamiento de <strong>1 hora</strong>. Si no fuiste tú, podrías estar ante un intento no autorizado de acceso.`

  const extraWarning = isLocked
    ? 'Para desbloquear tu cuenta, solicita un enlace de recuperación y define una nueva contraseña segura. Si además perdiste acceso a tu app de autenticación (2FA), contacta a un administrador.'
    : isAdminUnlock
      ? 'Si no solicitaste este restablecimiento o notas actividad inusual, inicia sesión y actualiza tu contraseña de inmediato desde el panel de Seguridad.'
      : 'Si se registran <strong>2 intentos fallidos adicionales</strong> al terminar esta hora, tu cuenta se bloqueará automáticamente hasta que la recuperes por correo.'

  const ctaLabel = isLocked
    ? 'Recuperar cuenta y desbloquear'
    : isAdminUnlock
      ? 'Ir a VyM Desk'
      : 'Cambiar contraseña / Proteger cuenta'

  const detailsSection = isAdminUnlock
    ? ''
    : `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px 0;background-color:#FAF6EE;border:1px solid #E2D8C6;border-radius:12px;">
        <tr>
          <td style="padding:14px 16px;font-size:12px;line-height:1.7;color:#564E43;">
            <div><strong style="color:#1F1B16;">Fecha y hora:</strong> ${escapeHtml(timestampLabel)}</div>
            <div><strong style="color:#1F1B16;">Origen:</strong> ${escapeHtml(originLabel || 'Inicio de sesión')}</div>
            <div><strong style="color:#1F1B16;">Dispositivo:</strong> ${escapeHtml(device || 'No disponible')}</div>
            <div><strong style="color:#1F1B16;">Dirección IP:</strong> <span style="font-family:monospace;">${escapeHtml(ip || 'No disponible')}</span></div>
            <div><strong style="color:#1F1B16;">Ubicación aproximada (por IP):</strong> ${escapeHtml(location || 'Ubicación no determinable')}</div>
          </td>
        </tr>
      </table>
    `

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F5F0E6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F1B16;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F0E6;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#FFFDF8;border:1px solid #E2D8C6;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:26px 32px 18px 32px;border-bottom:1px solid #EEE6D6;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="vertical-align:middle;padding-right:12px;">
                      <img src="https://vym-desk.app/pwa-192x192.png" alt="VyM Desk" width="38" height="38" style="display:block;border-radius:10px;" />
                    </td>
                    <td style="vertical-align:middle;">
                      <div style="font-size:17px;font-weight:700;color:#1F1B16;line-height:1.2;">VyM Desk</div>
                      <div style="font-size:12px;color:#7A7062;margin-top:2px;">Protección y Seguridad de Cuenta</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 32px;">
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 18px 0;background-color:${badgeBg};border:1px solid ${badgeBorder};border-radius:10px;">
                  <tr>
                    <td style="padding:8px 12px;font-size:12px;font-weight:600;color:${badgeColor};">
                      ${escapeHtml(badgeText)}
                    </td>
                  </tr>
                </table>
                <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:600;color:#1F1B16;line-height:1.3;">
                  ${escapeHtml(title)}
                </h1>
                <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#564E43;">
                  ${intro}
                </p>
                ${detailsSection}
                <p style="margin:0 0 22px 0;font-size:13px;line-height:1.6;color:#564E43;">
                  ${extraWarning}
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px 0;">
                  <tr>
                    <td style="border-radius:10px;background-color:${isLocked ? '#DC2626' : '#059669'};">
                      <a href="${escapeHtml(recoveryUrl)}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                        ${escapeHtml(ctaLabel)}
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;font-size:12px;line-height:1.5;color:#7A7062;">
                  Si el botón no funciona, abre este enlace:<br />
                  <a href="${escapeHtml(recoveryUrl)}" style="color:#047857;word-break:break-all;">${escapeHtml(recoveryUrl)}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px;background-color:#FAF6EE;border-top:1px solid #EEE6D6;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#7A7062;">
                  Nota: la ubicación aproximada se calcula a partir de la dirección IP y puede reflejar el nodo de tu proveedor de internet o red móvil.<br />
                  Enviado automáticamente desde <a href="https://vym-desk.app" style="color:#564E43;text-decoration:none;">vym-desk.app</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

async function sendResendEmail({
  to,
  subject,
  html,
}: {
  to: string
  subject: string
  html: string
}): Promise<boolean> {
  const apiKey = Deno.env.get('RESEND_API_KEY')?.trim()
  if (!apiKey) {
    console.warn('[auth-security-guard] RESEND_API_KEY no configurada; se omite envío de correo.')
    return false
  }
  const from = Deno.env.get('RESEND_FROM_EMAIL')?.trim() || 'VyM Desk <noreply@vym-desk.app>'

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    })
    if (!res.ok) {
      const errBody = await res.text().catch(() => '')
      console.error('[auth-security-guard] Error Resend:', res.status, errBody)
      return false
    }
    return true
  } catch (err) {
    console.error('[auth-security-guard] Fallo de red al llamar Resend:', err)
    return false
  }
}

function buildStatusPayload(row: LockRow | null, nowMs: number) {
  if (!row) {
    const next = getNextStage(0)
    return {
      locked: false,
      accountLocked: false,
      level: 0,
      remainingSeconds: 0,
      attemptsInLevel: 0,
      maxAttemptsForNextLevel: next.maxAttempts,
      nextCooldownMinutes: Math.round(next.durationSeconds / 60),
    }
  }

  if (row.cuenta_bloqueada) {
    return {
      locked: true,
      accountLocked: true,
      level: 5,
      remainingSeconds: 0,
      attemptsInLevel: 0,
      maxAttemptsForNextLevel: 0,
      nextCooldownMinutes: 0,
    }
  }

  const lastAttemptMs = row.ultimo_intento_en ? Date.parse(row.ultimo_intento_en) : 0
  const lockedUntilMs = row.bloqueado_hasta ? Date.parse(row.bloqueado_hasta) : 0
  const isCoolingDown = lockedUntilMs > nowMs

  if (!isCoolingDown && lastAttemptMs > 0 && nowMs - lastAttemptMs > WINDOW_RESET_MS) {
    const next = getNextStage(0)
    return {
      locked: false,
      accountLocked: false,
      level: 0,
      remainingSeconds: 0,
      attemptsInLevel: 0,
      maxAttemptsForNextLevel: next.maxAttempts,
      nextCooldownMinutes: Math.round(next.durationSeconds / 60),
    }
  }

  const level = Math.max(0, Math.min(5, Number(row.nivel_cooldown) || 0))
  const next = getNextStage(level)

  return {
    locked: isCoolingDown,
    accountLocked: false,
    level,
    remainingSeconds: isCoolingDown ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)) : 0,
    attemptsInLevel: Number(row.intentos_en_nivel) || 0,
    maxAttemptsForNextLevel: next.maxAttempts,
    nextCooldownMinutes: Math.round(next.durationSeconds / 60),
  }
}

async function findAuthUserIdByEmail(
  adminClient: ReturnType<typeof createClient>,
  email: string
): Promise<string | null> {
  try {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    })
    if (error || !data?.users) return null
    const match = data.users.find((u) => u.email?.trim().toLowerCase() === email)
    return match?.id ?? null
  } catch {
    return null
  }
}

async function insertSecurityEvent(
  adminClient: ReturnType<typeof createClient>,
  {
    userId,
    email,
    tipo,
    dispositivo,
    detalle,
  }: {
    userId: string | null
    email: string
    tipo: string
    dispositivo: string | null
    detalle: Record<string, unknown>
  }
) {
  if (!userId) return
  try {
    await adminClient.from('eventos_seguridad').insert({
      usuario_id: userId,
      usuario_email: email,
      tipo,
      dispositivo: dispositivo ? dispositivo.slice(0, 160) : null,
      detalle,
    })
  } catch (err) {
    console.warn('[auth-security-guard] No se pudo insertar eventos_seguridad:', err)
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const action = typeof body?.action === 'string' ? body.action.trim().toLowerCase() : ''

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const appBaseUrl = (Deno.env.get('APP_BASE_URL') ?? 'https://vym-desk.app').replace(/\/+$/, '')

    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const authHeader = req.headers.get('Authorization')
    let callerUser: { id: string; email?: string } | null = null
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      })
      const { data } = await callerClient.auth.getUser().catch(() => ({ data: { user: null } }))
      if (data?.user?.id) {
        callerUser = data.user
      }
    }

    const nowDate = new Date()
    const nowMs = nowDate.getTime()

    // ── 1. STATUS ──
    if (action === 'status') {
      const email = normalizeEmail(body?.email) || normalizeEmail(callerUser?.email)
      if (!email) {
        return jsonResponse(buildStatusPayload(null, nowMs))
      }

      const { data: row } = await adminClient
        .from('auth_bloqueos_seguridad')
        .select('*')
        .eq('email', email)
        .maybeSingle()

      return jsonResponse(buildStatusPayload((row as LockRow | null) ?? null, nowMs))
    }

    // ── 2. RECORD FAILURE ──
    if (action === 'record_failure') {
      const email = normalizeEmail(body?.email) || normalizeEmail(callerUser?.email)
      if (!email) {
        return jsonResponse({ error: 'Se requiere un correo válido.' }, 400)
      }

      const origin = typeof body?.origin === 'string' ? body.origin.trim() : 'login'
      const device =
        typeof body?.device === 'string' && body.device.trim()
          ? body.device.trim().slice(0, 160)
          : (req.headers.get('user-agent') || 'Dispositivo desconocido').slice(0, 160)
      const ip = extractClientIp(req)

      const { data: existingData } = await adminClient
        .from('auth_bloqueos_seguridad')
        .select('*')
        .eq('email', email)
        .maybeSingle()

      const existing = (existingData as LockRow | null) ?? null

      // Si ya está bloqueada permanentemente o en enfriamiento activo, devolver estado actual
      if (existing?.cuenta_bloqueada) {
        return jsonResponse(buildStatusPayload(existing, nowMs))
      }
      const existingLockMs = existing?.bloqueado_hasta ? Date.parse(existing.bloqueado_hasta) : 0
      if (existing && existingLockMs > nowMs) {
        return jsonResponse(buildStatusPayload(existing, nowMs))
      }

      // Reiniciar progresión si pasaron >24h desde el último fallo
      const lastAttemptMs = existing?.ultimo_intento_en ? Date.parse(existing.ultimo_intento_en) : 0
      const expiredWindow = lastAttemptMs > 0 && nowMs - lastAttemptMs > WINDOW_RESET_MS

      let level = expiredWindow ? 0 : Math.max(0, Math.min(4, Number(existing?.nivel_cooldown) || 0))
      let attemptsInLevel = expiredWindow ? 0 : Number(existing?.intentos_en_nivel) || 0
      const totalAttempts = (expiredWindow ? 0 : Number(existing?.intentos_totales) || 0) + 1

      attemptsInLevel += 1
      const targetStage = getNextStage(level)

      let blockedUntil: string | null = null
      let accountLocked = false
      let lockedAt: string | null = existing?.bloqueada_en ?? null
      let alert1hSentAt: string | null = expiredWindow
        ? null
        : existing?.alerta_1h_enviada_en ?? null
      let alertLockSentAt: string | null = expiredWindow
        ? null
        : existing?.alerta_bloqueo_enviada_en ?? null
      let location = existing?.ultima_ubicacion ?? null
      let triggeredAlertKind: 'alert_1h' | 'account_locked' | null = null

      if (attemptsInLevel >= targetStage.maxAttempts) {
        level = targetStage.level
        attemptsInLevel = 0

        if (targetStage.lockAccount) {
          accountLocked = true
          lockedAt = nowDate.toISOString()
          blockedUntil = null
          location = await resolveApproximateLocation(req, ip)
          triggeredAlertKind = 'account_locked'
        } else {
          blockedUntil = new Date(nowMs + targetStage.durationSeconds * 1000).toISOString()
          if (level === 4) {
            location = await resolveApproximateLocation(req, ip)
            triggeredAlertKind = 'alert_1h'
          }
        }
      }

      // Solo enviar correo si la cuenta existe y está activa en usuarios_autorizados (anti-spam)
      if (triggeredAlertKind) {
        const { data: authorizedRow } = await adminClient
          .from('usuarios_autorizados')
          .select('email, activo')
          .ilike('email', email)
          .maybeSingle()

        if (authorizedRow?.activo === true) {
          const prevAlertIso =
            triggeredAlertKind === 'account_locked' ? alertLockSentAt : alert1hSentAt
          const prevAlertMs = prevAlertIso ? Date.parse(prevAlertIso) : 0
          const shouldSend = !prevAlertMs || nowMs - prevAlertMs > EMAIL_DEDUP_MS

          const targetUserId = await findAuthUserIdByEmail(adminClient, email)
          await insertSecurityEvent(adminClient, {
            userId: targetUserId,
            email,
            tipo: triggeredAlertKind === 'account_locked' ? 'ACCOUNT_LOCKED' : 'BRUTE_FORCE_ALERT',
            dispositivo: device,
            detalle: {
              origen: origin,
              ip,
              ubicacion: location,
              intentos_totales: totalAttempts,
              nivel: level,
            },
          })

          if (shouldSend) {
            const recoveryUrl = `${appBaseUrl}/login?recover=1&email=${encodeURIComponent(email)}`
            const html = buildSecurityEmailHtml({
              kind: triggeredAlertKind,
              email,
              ip,
              location: location || 'Ubicación no determinable',
              device,
              originLabel: ORIGIN_LABELS[origin] || 'Inicio de sesión',
              timestampLabel: formatDateTimeEs(nowDate),
              recoveryUrl,
            })
            const subject =
              triggeredAlertKind === 'account_locked'
                ? 'Cuenta bloqueada por seguridad en VyM Desk'
                : 'Alerta de seguridad: múltiples intentos fallidos en VyM Desk'

            const sent = await sendResendEmail({ to: email, subject, html })
            if (sent) {
              if (triggeredAlertKind === 'account_locked') {
                alertLockSentAt = nowDate.toISOString()
              } else {
                alert1hSentAt = nowDate.toISOString()
              }
            }
          }
        }
      }

      const nextRow: LockRow = {
        email,
        intentos_en_nivel: attemptsInLevel,
        intentos_totales: totalAttempts,
        nivel_cooldown: level,
        bloqueado_hasta: blockedUntil,
        cuenta_bloqueada: accountLocked,
        bloqueada_en: lockedAt,
        ultimo_intento_en: nowDate.toISOString(),
        alerta_1h_enviada_en: alert1hSentAt,
        alerta_bloqueo_enviada_en: alertLockSentAt,
        ultima_ip: ip,
        ultima_ubicacion: location,
        ultimo_dispositivo: device,
        ultimo_origen: origin,
      }

      await adminClient.from('auth_bloqueos_seguridad').upsert(
        {
          ...nextRow,
          updated_at: nowDate.toISOString(),
        },
        { onConflict: 'email' }
      )

      return jsonResponse(buildStatusPayload(nextRow, nowMs))
    }

    // ── 3. RECORD SUCCESS (requiere JWT válido) ──
    if (action === 'record_success') {
      const callerEmail = normalizeEmail(callerUser?.email)
      if (!callerUser || !callerEmail) {
        return jsonResponse({ error: 'Sesión no autenticada.' }, 401)
      }

      const { data: existing } = await adminClient
        .from('auth_bloqueos_seguridad')
        .select('*')
        .eq('email', callerEmail)
        .maybeSingle()

      const row = (existing as LockRow | null) ?? null
      if (row?.cuenta_bloqueada) {
        return jsonResponse({
          ok: false,
          accountLocked: true,
          locked: true,
          level: 5,
          remainingSeconds: 0,
        })
      }

      if (row) {
        await adminClient
          .from('auth_bloqueos_seguridad')
          .update({
            intentos_en_nivel: 0,
            intentos_totales: 0,
            nivel_cooldown: 0,
            bloqueado_hasta: null,
            updated_at: nowDate.toISOString(),
          })
          .eq('email', callerEmail)
      }

      return jsonResponse({
        ok: true,
        accountLocked: false,
        locked: false,
        level: 0,
        remainingSeconds: 0,
      })
    }

    // ── 4. ADMIN UNLOCK / RESET 2FA (requiere admin activo) ──
    if (action === 'admin_unlock') {
      const callerEmail = normalizeEmail(callerUser?.email)
      if (!callerUser || !callerEmail) {
        return jsonResponse({ error: 'No autorizado.' }, 401)
      }

      const { data: callerRecord, error: callerRecErr } = await adminClient
        .from('usuarios_autorizados')
        .select('rol, activo')
        .ilike('email', callerEmail)
        .single()

      if (callerRecErr || callerRecord?.rol !== 'admin' || callerRecord?.activo !== true) {
        return jsonResponse(
          { error: 'Solo administradores activos pueden desbloquear cuentas o restablecer 2FA.' },
          403
        )
      }

      const targetEmail = normalizeEmail(body?.targetEmail)
      const resetMfa = body?.resetMfa === true

      if (!targetEmail) {
        return jsonResponse({ error: 'Se requiere un correo electrónico objetivo válido.' }, 400)
      }

      if (resetMfa && targetEmail === callerEmail) {
        return jsonResponse(
          { error: 'Para desactivar tu propio 2FA usa tu panel de Seguridad.' },
          400
        )
      }

      // 4A. Limpiar bloqueo en auth_bloqueos_seguridad
      await adminClient
        .from('auth_bloqueos_seguridad')
        .upsert(
          {
            email: targetEmail,
            intentos_en_nivel: 0,
            intentos_totales: 0,
            nivel_cooldown: 0,
            bloqueado_hasta: null,
            cuenta_bloqueada: false,
            bloqueada_en: null,
            alerta_1h_enviada_en: null,
            alerta_bloqueo_enviada_en: null,
            updated_at: nowDate.toISOString(),
          },
          { onConflict: 'email' }
        )

      const targetUserId = await findAuthUserIdByEmail(adminClient, targetEmail)
      let deletedFactors = 0

      // 4B. Si se solicitó reset 2FA, eliminar todos los factores TOTP en Supabase Auth Admin
      if (resetMfa && targetUserId) {
        const listRes = await adminClient.auth.admin.mfa.listFactors({ userId: targetUserId })
        const factors = listRes?.data?.factors ?? []
        for (const factor of factors) {
          if (factor?.id) {
            const delRes = await adminClient.auth.admin.mfa.deleteFactor({
              userId: targetUserId,
              id: factor.id,
            })
            if (!delRes.error) {
              deletedFactors += 1
            }
          }
        }

        await insertSecurityEvent(adminClient, {
          userId: targetUserId,
          email: targetEmail,
          tipo: 'MFA_ADMIN_RESET',
          dispositivo: `Admin: ${callerEmail}`,
          detalle: { por_admin: callerEmail, factores_eliminados: deletedFactors },
        })
      }

      await insertSecurityEvent(adminClient, {
        userId: targetUserId,
        email: targetEmail,
        tipo: 'ACCOUNT_UNLOCKED',
        dispositivo: `Admin: ${callerEmail}`,
        detalle: { via: 'admin', por_admin: callerEmail, reset_mfa: resetMfa },
      })

      // Notificación por correo (best-effort)
      const html = buildSecurityEmailHtml({
        kind: 'admin_unlocked',
        email: targetEmail,
        timestampLabel: formatDateTimeEs(nowDate),
        recoveryUrl: `${appBaseUrl}/login`,
        adminEmail: callerEmail,
        resetMfa,
      })
      await sendResendEmail({
        to: targetEmail,
        subject: resetMfa
          ? 'Tu verificación en 2 pasos (2FA) fue restablecida en VyM Desk'
          : 'Tu cuenta fue desbloqueada en VyM Desk',
        html,
      })

      return jsonResponse({
        ok: true,
        email: targetEmail,
        resetMfa,
        deletedFactors,
      })
    }

    return jsonResponse({ error: 'Acción no soportada.' }, 400)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    return jsonResponse({ error: message }, 500)
  }
})
