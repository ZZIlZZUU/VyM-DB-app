-- ============================================================
-- Migración: 20261209_programa_partes_detalle.sql
-- Descripción: Añade columnas opcionales `descripcion` y `referencia`
--              a `programa_partes` para soportar densidades Media y Densa
--              en la vista previa y exportación S-140.
-- ============================================================

ALTER TABLE public.programa_partes
  ADD COLUMN IF NOT EXISTS descripcion TEXT,
  ADD COLUMN IF NOT EXISTS referencia TEXT;
