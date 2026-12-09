-- ============================================================
-- Migración: 20261206_registro_invitados.sql
-- Descripción:
--   1. Agrega columnas `registro_completado` y `registro_completado_en`
--      a public.usuarios_autorizados para diferenciar invitados que
--      aún no completan su nombre/contraseña de cuentas verificadas.
--   2. Inicializa `registro_completado = true` solo una vez para cuentas
--      existentes que ya habían iniciado sesión en auth.users.
--   3. Agrega RPC `obtener_estado_acceso_usuarios()` (solo admins) para
--      consultar en vivo si el usuario ya abrió su invitación / inició sesión.
--   4. Agrega RPC `completar_registro_invitado(p_nombre)` para que el
--      nuevo invitado guarde su nombre y marque su registro completado.
-- ============================================================

DO $$
DECLARE
  v_col_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'usuarios_autorizados'
      AND column_name = 'registro_completado'
  ) INTO v_col_exists;

  ALTER TABLE public.usuarios_autorizados
    ADD COLUMN IF NOT EXISTS registro_completado BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS registro_completado_en TIMESTAMPTZ;

  -- Backfill único al crear la columna: las cuentas que ya iniciaron sesión
  -- previamente se consideran registradas; las invitaciones sin acceso quedan pendientes.
  IF NOT v_col_exists THEN
    UPDATE public.usuarios_autorizados ua
    SET
      registro_completado = true,
      registro_completado_en = COALESCE(u.last_sign_in_at, u.email_confirmed_at, NOW())
    FROM auth.users u
    WHERE LOWER(u.email) = LOWER(ua.email)
      AND u.last_sign_in_at IS NOT NULL;
  END IF;
END $$;

COMMENT ON COLUMN public.usuarios_autorizados.registro_completado IS 'Indica si el usuario invitado completó su primer registro (nombre y contraseña)';
COMMENT ON COLUMN public.usuarios_autorizados.registro_completado_en IS 'Fecha y hora en que el usuario completó su registro inicial';

-- 2. RPC para administradores: consultar estado real en auth.users sin exponer credenciales
CREATE OR REPLACE FUNCTION public.obtener_estado_acceso_usuarios()
RETURNS TABLE (
  email TEXT,
  invited_at TIMESTAMPTZ,
  email_confirmed_at TIMESTAMPTZ,
  last_sign_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  registro_completado BOOLEAN,
  registro_completado_en TIMESTAMPTZ,
  verificado BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
STABLE
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.es_admin() THEN
    RAISE EXCEPTION 'Solo un administrador activo puede consultar el estado de acceso.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    LOWER(ua.email)::TEXT AS email,
    u.invited_at,
    u.email_confirmed_at,
    u.last_sign_in_at,
    u.created_at,
    COALESCE(ua.registro_completado, false) AS registro_completado,
    ua.registro_completado_en,
    (u.email_confirmed_at IS NOT NULL OR u.last_sign_in_at IS NOT NULL) AS verificado
  FROM public.usuarios_autorizados ua
  LEFT JOIN auth.users u
    ON LOWER(u.email) = LOWER(ua.email);
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_estado_acceso_usuarios() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_estado_acceso_usuarios() TO authenticated;

-- 3. RPC para el propio usuario autenticado: completar su registro inicial
CREATE OR REPLACE FUNCTION public.completar_registro_invitado(p_nombre TEXT)
RETURNS public.usuarios_autorizados
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid           UUID := auth.uid();
  v_caller_email  TEXT := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  v_nombre_limpio TEXT := TRIM(COALESCE(p_nombre, ''));
  v_updated       public.usuarios_autorizados;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.'
      USING ERRCODE = '42501';
  END IF;

  IF v_caller_email = '' THEN
    SELECT LOWER(TRIM(u.email))
      INTO v_caller_email
    FROM auth.users u
    WHERE u.id = v_uid;
  END IF;

  IF LENGTH(v_nombre_limpio) < 2 THEN
    RAISE EXCEPTION 'Ingresa tu nombre completo (mínimo 2 caracteres).'
      USING ERRCODE = '22023';
  END IF;

  IF LENGTH(v_nombre_limpio) > 120 THEN
    v_nombre_limpio := LEFT(v_nombre_limpio, 120);
  END IF;

  UPDATE public.usuarios_autorizados
  SET
    nombre = v_nombre_limpio,
    registro_completado = true,
    registro_completado_en = COALESCE(registro_completado_en, NOW())
  WHERE LOWER(email) = v_caller_email
    AND activo = true
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tu cuenta no está autorizada o fue desactivada.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.completar_registro_invitado(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.completar_registro_invitado(TEXT) TO authenticated;
