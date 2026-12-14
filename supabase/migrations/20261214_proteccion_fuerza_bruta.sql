-- ============================================================
-- Migración: 20261214_proteccion_fuerza_bruta.sql
-- Descripción:
--   1. Tabla `public.auth_bloqueos_seguridad` (RLS cerrado: solo
--      service_role / Edge Function / RPCs SECURITY DEFINER) para
--      rastrear intentos fallidos, enfriamiento progresivo
--      (5m -> 15m -> 30m -> 1h -> bloqueo total) y trazabilidad
--      de IP / ubicación aproximada / dispositivo.
--   2. Extiende `public.registrar_evento_seguridad` para admitir:
--      BRUTE_FORCE_ALERT, ACCOUNT_LOCKED, ACCOUNT_UNLOCKED y
--      MFA_ADMIN_RESET.
--   3. RPC `public.desbloquear_mi_cuenta_recuperada()` para liberar
--      la cuenta tras restablecer contraseña desde /set-password.
--   4. RPC `public.obtener_estado_bloqueos_usuarios()` (solo admins)
--      para mostrar cuentas bloqueadas y si tienen 2FA activo.
-- ============================================================

-- 1. Tabla de estado de bloqueos y fuerza bruta por correo
CREATE TABLE IF NOT EXISTS public.auth_bloqueos_seguridad (
  email TEXT PRIMARY KEY,
  intentos_en_nivel INTEGER NOT NULL DEFAULT 0,
  intentos_totales INTEGER NOT NULL DEFAULT 0,
  nivel_cooldown INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta TIMESTAMPTZ,
  cuenta_bloqueada BOOLEAN NOT NULL DEFAULT false,
  bloqueada_en TIMESTAMPTZ,
  ultimo_intento_en TIMESTAMPTZ,
  alerta_1h_enviada_en TIMESTAMPTZ,
  alerta_bloqueo_enviada_en TIMESTAMPTZ,
  ultima_ip TEXT,
  ultima_ubicacion TEXT,
  ultimo_dispositivo TEXT,
  ultimo_origen TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_bloqueos_cuenta_bloqueada
  ON public.auth_bloqueos_seguridad (cuenta_bloqueada)
  WHERE cuenta_bloqueada = true;

ALTER TABLE public.auth_bloqueos_seguridad ENABLE ROW LEVEL SECURITY;

-- Sin políticas SELECT/INSERT/UPDATE/DELETE para anon ni authenticated:
-- solo service_role (Edge Functions) y RPCs SECURITY DEFINER pueden acceder.
REVOKE ALL ON TABLE public.auth_bloqueos_seguridad FROM PUBLIC;
REVOKE ALL ON TABLE public.auth_bloqueos_seguridad FROM anon;
REVOKE ALL ON TABLE public.auth_bloqueos_seguridad FROM authenticated;

COMMENT ON TABLE public.auth_bloqueos_seguridad IS
  'Estado persistente de protección contra fuerza bruta (enfriamientos progresivos, alerta 1h y bloqueo de cuenta hasta recuperación)';

-- 2. Extender tipos permitidos en registrar_evento_seguridad
CREATE OR REPLACE FUNCTION public.registrar_evento_seguridad(
  p_tipo TEXT,
  p_dispositivo TEXT DEFAULT NULL,
  p_detalle JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_email TEXT := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  v_tipo  TEXT := UPPER(TRIM(COALESCE(p_tipo, '')));
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  IF v_email = '' THEN
    SELECT LOWER(u.email) INTO v_email FROM auth.users u WHERE u.id = v_uid;
  END IF;

  IF v_tipo NOT IN (
    'LOGIN_OK',
    'MFA_ENROLLED',
    'MFA_DISABLED',
    'MFA_CHALLENGE_OK',
    'MFA_ADMIN_RESET',
    'PASSWORD_CHANGED',
    'PASSWORD_RESET_REQUESTED',
    'EMAIL_CHANGE_REQUESTED',
    'SIGN_OUT_OTHERS',
    'SIGN_OUT_ALL',
    'ACCOUNT_DEACTIVATED',
    'IDLE_LOGOUT',
    'BRUTE_FORCE_ALERT',
    'ACCOUNT_LOCKED',
    'ACCOUNT_UNLOCKED'
  ) THEN
    RAISE EXCEPTION 'Tipo de evento de seguridad no permitido: %', v_tipo
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.eventos_seguridad (
    usuario_id,
    usuario_email,
    tipo,
    dispositivo,
    detalle,
    created_at
  ) VALUES (
    v_uid,
    COALESCE(v_email, 'desconocido'),
    v_tipo,
    NULLIF(LEFT(TRIM(COALESCE(p_dispositivo, '')), 160), ''),
    COALESCE(p_detalle, '{}'::jsonb),
    NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_evento_seguridad(TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_evento_seguridad(TEXT, TEXT, JSONB) TO authenticated;

-- 3. RPC para el propio usuario autenticado tras recuperar contraseña en /set-password
CREATE OR REPLACE FUNCTION public.desbloquear_mi_cuenta_recuperada(
  p_dispositivo TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid           UUID := auth.uid();
  v_email         TEXT := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  v_estaba_bloq   BOOLEAN := false;
  v_nivel_previo  INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'desbloqueada', false);
  END IF;

  IF v_email = '' THEN
    SELECT LOWER(TRIM(u.email)) INTO v_email FROM auth.users u WHERE u.id = v_uid;
  END IF;

  IF v_email IS NULL OR v_email = '' THEN
    RETURN jsonb_build_object('ok', false, 'desbloqueada', false);
  END IF;

  SELECT cuenta_bloqueada, nivel_cooldown
    INTO v_estaba_bloq, v_nivel_previo
  FROM public.auth_bloqueos_seguridad
  WHERE email = v_email;

  UPDATE public.auth_bloqueos_seguridad
  SET
    intentos_en_nivel = 0,
    intentos_totales = 0,
    nivel_cooldown = 0,
    bloqueado_hasta = NULL,
    cuenta_bloqueada = false,
    bloqueada_en = NULL,
    alerta_1h_enviada_en = NULL,
    alerta_bloqueo_enviada_en = NULL,
    updated_at = NOW()
  WHERE email = v_email;

  IF COALESCE(v_estaba_bloq, false) OR COALESCE(v_nivel_previo, 0) > 0 THEN
    INSERT INTO public.eventos_seguridad (
      usuario_id,
      usuario_email,
      tipo,
      dispositivo,
      detalle,
      created_at
    ) VALUES (
      v_uid,
      v_email,
      'ACCOUNT_UNLOCKED',
      NULLIF(LEFT(TRIM(COALESCE(p_dispositivo, '')), 160), ''),
      jsonb_build_object(
        'via', 'password_recovery',
        'estaba_bloqueada', COALESCE(v_estaba_bloq, false),
        'nivel_previo', COALESCE(v_nivel_previo, 0)
      ),
      NOW()
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'desbloqueada', COALESCE(v_estaba_bloq, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.desbloquear_mi_cuenta_recuperada(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.desbloquear_mi_cuenta_recuperada(TEXT) TO authenticated;

-- 4. RPC solo para administradores: consultar bloqueos de seguridad y estado 2FA
CREATE OR REPLACE FUNCTION public.obtener_estado_bloqueos_usuarios()
RETURNS TABLE (
  email TEXT,
  cuenta_bloqueada BOOLEAN,
  nivel_cooldown INTEGER,
  bloqueado_hasta TIMESTAMPTZ,
  intentos_totales INTEGER,
  bloqueada_en TIMESTAMPTZ,
  ultima_ip TEXT,
  ultima_ubicacion TEXT,
  ultimo_dispositivo TEXT,
  tiene_mfa BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
STABLE
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.es_admin() THEN
    RAISE EXCEPTION 'Solo un administrador activo puede consultar bloqueos de seguridad.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    LOWER(ua.email)::TEXT AS email,
    COALESCE(b.cuenta_bloqueada, false) AS cuenta_bloqueada,
    COALESCE(b.nivel_cooldown, 0) AS nivel_cooldown,
    b.bloqueado_hasta,
    COALESCE(b.intentos_totales, 0) AS intentos_totales,
    b.bloqueada_en,
    b.ultima_ip,
    b.ultima_ubicacion,
    b.ultimo_dispositivo,
    EXISTS (
      SELECT 1
      FROM auth.mfa_factors mf
      WHERE mf.user_id = u.id
        AND mf.status = 'verified'
    ) AS tiene_mfa
  FROM public.usuarios_autorizados ua
  LEFT JOIN public.auth_bloqueos_seguridad b
    ON b.email = LOWER(ua.email)
  LEFT JOIN auth.users u
    ON LOWER(u.email) = LOWER(ua.email);
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_estado_bloqueos_usuarios() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_estado_bloqueos_usuarios() TO authenticated;
