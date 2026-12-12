-- ============================================================
-- Migración: 20261211_programas_asamblea.sql
-- Descripción: Catálogo y caché de programas oficiales de
--              Asamblea (JW.org), bucket Storage para
--              ilustraciones y vínculo en eventos_reunion.
-- ============================================================

-- 1. Tabla de programas oficiales de asamblea (análoga a epub_disponibles)
CREATE TABLE IF NOT EXISTS public.programas_asamblea (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pub_code VARCHAR(30) NOT NULL UNIQUE,       -- ej. 'ca-copgm27', 'ca-brpgm27'
  tipo_asamblea VARCHAR(30) NOT NULL,         -- 'asamblea_circuito' | 'asamblea_regional'
  subtipo VARCHAR(30),                        -- 'con_sc' | 'con_sucursal' | NULL
  anio_servicio VARCHAR(15) NOT NULL,         -- ej. '2026-2027'
  titulo_publicacion TEXT NOT NULL,
  tema TEXT,
  texto_biblico VARCHAR(120),
  hora_inicio VARCHAR(10),                    -- ej. '09:40'
  hora_fin VARCHAR(10),                       -- ej. '15:55'
  imagen_url TEXT,                            -- Banner oficial JW CDN (1200x600)
  imagen_portada_url TEXT,                    -- Portada vertical JW CDN (300x489)
  imagen_storage_path TEXT,                   -- Ruta en bucket 'programas-asamblea'
  jw_org_url TEXT,                            -- URL canónica en jw.org
  jw_finder_url TEXT,                         -- https://www.jw.org/finder?wtlocale=S&pub=...
  pdf_url TEXT,
  indicaciones_busqueda JSONB,                -- { jwLibrary, jwOrg, urlCorta }
  sincronizado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Índices de consulta rápida
CREATE INDEX IF NOT EXISTS idx_programas_asamblea_tipo_anio
  ON public.programas_asamblea(tipo_asamblea, subtipo, anio_servicio);

-- Habilitar RLS en programas_asamblea
ALTER TABLE public.programas_asamblea ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura programas_asamblea" ON public.programas_asamblea;
CREATE POLICY "Lectura programas_asamblea"
  ON public.programas_asamblea FOR SELECT
  TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "Escritura service_role programas_asamblea" ON public.programas_asamblea;
CREATE POLICY "Escritura service_role programas_asamblea"
  ON public.programas_asamblea FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 2. Bucket público de Storage para ilustraciones de asambleas (sin bloqueos CORS)
INSERT INTO storage.buckets (id, name, public)
VALUES ('programas-asamblea', 'programas-asamblea', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Lectura publica programas-asamblea" ON storage.objects;
CREATE POLICY "Lectura publica programas-asamblea"
  ON storage.objects FOR SELECT
  TO authenticated, anon
  USING (bucket_id = 'programas-asamblea');

DROP POLICY IF EXISTS "Insercion service_role programas-asamblea" ON storage.objects;
CREATE POLICY "Insercion service_role programas-asamblea"
  ON storage.objects FOR INSERT
  TO service_role
  WITH CHECK (bucket_id = 'programas-asamblea');

DROP POLICY IF EXISTS "Actualizacion service_role programas-asamblea" ON storage.objects;
CREATE POLICY "Actualizacion service_role programas-asamblea"
  ON storage.objects FOR UPDATE
  TO service_role
  USING (bucket_id = 'programas-asamblea')
  WITH CHECK (bucket_id = 'programas-asamblea');

DROP POLICY IF EXISTS "Eliminacion service_role programas-asamblea" ON storage.objects;
CREATE POLICY "Eliminacion service_role programas-asamblea"
  ON storage.objects FOR DELETE
  TO service_role
  USING (bucket_id = 'programas-asamblea');

-- 3. Ampliación de eventos_reunion para vincular modalidad y metadatos del programa
ALTER TABLE public.eventos_reunion
  ADD COLUMN IF NOT EXISTS subtipo_evento VARCHAR(30),
  ADD COLUMN IF NOT EXISTS programa_asamblea_id UUID REFERENCES public.programas_asamblea(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS datos_programa JSONB;

CREATE INDEX IF NOT EXISTS idx_eventos_reunion_programa_asamblea
  ON public.eventos_reunion(programa_asamblea_id);

COMMENT ON COLUMN public.eventos_reunion.subtipo_evento IS 'Modalidad específica del evento (ej. con_sc | con_sucursal para asamblea_circuito)';
COMMENT ON COLUMN public.eventos_reunion.programa_asamblea_id IS 'Referencia al programa oficial cargado en programas_asamblea';
COMMENT ON COLUMN public.eventos_reunion.datos_programa IS 'Snapshot JSON con tema, texto bíblico, ilustración, enlaces e indicaciones del programa';
