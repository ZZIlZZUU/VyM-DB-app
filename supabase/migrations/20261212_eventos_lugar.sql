-- ============================================================
-- Migración: 20261212_eventos_lugar.sql
-- Descripción: Añade el campo lugar a eventos_reunion para
--              Asamblea de Circuito, Asamblea Regional y
--              Conmemoración.
-- ============================================================

ALTER TABLE public.eventos_reunion
  ADD COLUMN IF NOT EXISTS lugar VARCHAR(200);

COMMENT ON COLUMN public.eventos_reunion.lugar IS 'Lugar, sede o dirección del evento (Asamblea de Circuito, Asamblea Regional o Conmemoración)';
