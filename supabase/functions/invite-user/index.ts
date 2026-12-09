import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function sanitizeRedirectUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return undefined
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
  } catch {
    // Ignorar URL inválida
  }
  return undefined
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const rawEmail = typeof body?.email === 'string' ? body.email : ''
    const targetEmail = rawEmail.trim().toLowerCase()
    const targetRol = body?.rol === 'admin' ? 'admin' : 'editor'
    const redirectTo = sanitizeRedirectUrl(body?.redirectTo)

    if (!targetEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(targetEmail)) {
      return jsonResponse({ error: 'Se requiere un correo electrónico válido.' }, 400)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'No autorizado.' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    // 1. Validar sesión del caller
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user: caller },
      error: callerErr,
    } = await callerClient.auth.getUser()

    if (callerErr || !caller?.email) {
      return jsonResponse({ error: 'Token inválido o expirado.' }, 401)
    }

    // 2. Cliente service_role para verificar rol y gestionar invitación
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: callerRecord, error: callerRecordErr } = await adminClient
      .from('usuarios_autorizados')
      .select('rol, activo')
      .ilike('email', caller.email.trim().toLowerCase())
      .single()

    if (callerRecordErr || callerRecord?.rol !== 'admin' || callerRecord?.activo !== true) {
      return jsonResponse({ error: 'Solo administradores activos pueden invitar usuarios.' }, 403)
    }

    // 3. Evitar duplicados o sobrescritura de cuentas existentes (incluyendo admins activos)
    const { data: existingUser, error: existingErr } = await adminClient
      .from('usuarios_autorizados')
      .select('email')
      .ilike('email', targetEmail)
      .maybeSingle()

    if (existingErr) {
      throw existingErr
    }

    if (existingUser) {
      return jsonResponse(
        {
          code: '23505',
          error: 'Este correo ya está en la lista de usuarios autorizados.',
        },
        409
      )
    }

    // 4. Registrar primero en usuarios_autorizados (el invitado definirá su nombre al aceptar)
    const baseRecord = {
      email: targetEmail,
      nombre: null,
      rol: targetRol,
      activo: true,
    }

    let { error: insertErr } = await adminClient
      .from('usuarios_autorizados')
      .insert({ ...baseRecord, registro_completado: false })

    // Compatibilidad si la Edge Function se despliega antes que la migración 20261206
    if (insertErr?.code === '42703') {
      const retry = await adminClient.from('usuarios_autorizados').insert(baseRecord)
      insertErr = retry.error
    }

    if (insertErr) {
      if (insertErr.code === '23505') {
        return jsonResponse(
          { code: '23505', error: 'Este correo ya está en la lista de usuarios autorizados.' },
          409
        )
      }
      throw insertErr
    }

    // 5. Enviar correo de invitación con redirección a la página dedicada de registro
    const inviteOptions: { redirectTo?: string; data: { rol: string } } = {
      data: { rol: targetRol },
    }
    if (redirectTo) {
      inviteOptions.redirectTo = redirectTo
    }

    const { data: inviteData, error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(
      targetEmail,
      inviteOptions
    )

    if (inviteErr) {
      // Rollback limpio del registro recién insertado
      await adminClient.from('usuarios_autorizados').delete().ilike('email', targetEmail)
      return jsonResponse(
        { error: inviteErr.message || 'No se pudo enviar el correo de invitación.' },
        400
      )
    }

    return jsonResponse({
      ok: true,
      email: targetEmail,
      rol: targetRol,
      user: inviteData?.user ?? null,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    return jsonResponse({ error: message }, 500)
  }
})
