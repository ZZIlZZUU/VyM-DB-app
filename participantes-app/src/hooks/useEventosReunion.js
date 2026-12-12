import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

let memoryEventos = null
let inflightEventosPromise = null

export function useEventosReunion() {
  const [eventos, setEventos] = useState(() => {
    if (memoryEventos) return memoryEventos
    try {
      const cached = localStorage.getItem('app_eventos_cache')
      if (cached) {
        memoryEventos = JSON.parse(cached)
        return memoryEventos
      }
      return []
    } catch {
      return []
    }
  })
  const [loading, setLoading] = useState(!memoryEventos)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function extraerMetaVisitante(descripcion) {
    if (!descripcion) return { nombre_visitante: '', oracion_visitante: true }
    const match = descripcion.match(/\[VISITANTE:\s*([^\]|]+)(?:\|\s*ORACION:\s*(true|false))?\]/)
    if (match) {
      return {
        nombre_visitante: match[1]?.trim() || '',
        oracion_visitante: match[2] ? match[2] === 'true' : true,
      }
    }
    return { nombre_visitante: '', oracion_visitante: true }
  }

  const fetchEventos = useCallback(async (force = true) => {
    try {
      setError(null)
      if (!force && memoryEventos) {
        setEventos(memoryEventos)
        setLoading(false)
        return memoryEventos
      }

      if (!force && inflightEventosPromise) {
        const res = await inflightEventosPromise
        if (res) setEventos(res)
        return res
      }

      inflightEventosPromise = supabase
        .from('eventos_reunion')
        .select('*')
        .order('fecha_original', { ascending: true })
        .then(({ data, error: err }) => {
          if (err) {
            console.warn('[useEventosReunion] Tabla no encontrada o error:', err.message)
            return null
          }
          const procesados = (data || []).map(row => {
            const meta = extraerMetaVisitante(row.descripcion)
            return {
              ...row,
              nombre_visitante: row.nombre_visitante || meta.nombre_visitante || '',
              oracion_visitante: row.oracion_visitante != null ? row.oracion_visitante : meta.oracion_visitante,
            }
          })
          memoryEventos = procesados
          localStorage.setItem('app_eventos_cache', JSON.stringify(procesados))
          return procesados
        })
        .finally(() => {
          inflightEventosPromise = null
        })

      const procesados = await inflightEventosPromise
      if (procesados) {
        setEventos(procesados)
        window.dispatchEvent(new CustomEvent('eventos-actualizados', { detail: procesados }))
      }
    } catch (err) {
      console.warn('[useEventosReunion] Excepción al obtener eventos:', err)
      setError(err?.message || 'Error al obtener eventos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchEventos(false)

    function handleRealtimeChange(e) {
      if (e.detail?.table === 'eventos_reunion') {
        fetchEventos(true)
      }
    }

    function handleLocalEventosUpdate(e) {
      if (Array.isArray(e.detail)) {
        setEventos(e.detail)
      }
    }

    window.addEventListener('vym-realtime-change', handleRealtimeChange)
    window.addEventListener('eventos-actualizados', handleLocalEventosUpdate)

    return () => {
      window.removeEventListener('vym-realtime-change', handleRealtimeChange)
      window.removeEventListener('eventos-actualizados', handleLocalEventosUpdate)
    }
  }, [fetchEventos])

  const guardarEvento = useCallback(async (evento) => {
    setSaving(true)
    setError(null)
    try {
      const nombreVisitante = evento.nombre_visitante?.trim() || ''
      const oracionVisitante = evento.oracion_visitante !== false

      // Enriquecer descripción con metadatos para redundancia y fallback seguro
      let descFinal = evento.descripcion?.trim() || ''
      if (nombreVisitante) {
        descFinal = descFinal.replace(/\[VISITANTE:[^\]]+\]/, '').trim()
        const tag = `[VISITANTE: ${nombreVisitante} | ORACION: ${oracionVisitante}]`
        descFinal = descFinal ? `${descFinal} ${tag}` : tag
      } else {
        descFinal = descFinal.replace(/\[VISITANTE:[^\]]+\]/, '').trim()
      }

      const payloadConColumnas = {
        semana_id: evento.semana_id || null,
        tipo_evento: evento.tipo_evento,
        titulo_evento: evento.titulo_evento?.trim(),
        fecha_original: evento.fecha_original || null,
        fecha_efectiva: evento.fecha_efectiva || null,
        hora_efectiva: evento.hora_efectiva || null,
        afecta_reunion: evento.afecta_reunion || 'entre_semana',
        descripcion: descFinal || null,
        nombre_visitante: nombreVisitante || null,
        oracion_visitante: oracionVisitante,
        subtipo_evento: evento.subtipo_evento || null,
        programa_asamblea_id: evento.programa_asamblea_id || null,
        datos_programa: evento.datos_programa || null,
        lugar: evento.lugar?.trim() || null,
      }

      const payloadSinLugar = {
        semana_id: evento.semana_id || null,
        tipo_evento: evento.tipo_evento,
        titulo_evento: evento.titulo_evento?.trim(),
        fecha_original: evento.fecha_original || null,
        fecha_efectiva: evento.fecha_efectiva || null,
        hora_efectiva: evento.hora_efectiva || null,
        afecta_reunion: evento.afecta_reunion || 'entre_semana',
        descripcion: descFinal || null,
        nombre_visitante: nombreVisitante || null,
        oracion_visitante: oracionVisitante,
        subtipo_evento: evento.subtipo_evento || null,
        programa_asamblea_id: evento.programa_asamblea_id || null,
        datos_programa: evento.datos_programa || null,
      }

      const payloadSinPrograma = {
        semana_id: evento.semana_id || null,
        tipo_evento: evento.tipo_evento,
        titulo_evento: evento.titulo_evento?.trim(),
        fecha_original: evento.fecha_original || null,
        fecha_efectiva: evento.fecha_efectiva || null,
        hora_efectiva: evento.hora_efectiva || null,
        afecta_reunion: evento.afecta_reunion || 'entre_semana',
        descripcion: descFinal || null,
        nombre_visitante: nombreVisitante || null,
        oracion_visitante: oracionVisitante,
      }

      const payloadSinColumnas = {
        semana_id: evento.semana_id || null,
        tipo_evento: evento.tipo_evento,
        titulo_evento: evento.titulo_evento?.trim(),
        fecha_original: evento.fecha_original || null,
        fecha_efectiva: evento.fecha_efectiva || null,
        hora_efectiva: evento.hora_efectiva || null,
        afecta_reunion: evento.afecta_reunion || 'entre_semana',
        descripcion: descFinal || null,
      }

      let res
      const intentarGuardar = async (payload) => {
        if (evento.id) {
          return await supabase
            .from('eventos_reunion')
            .update(payload)
            .eq('id', evento.id)
            .select()
            .single()
        } else {
          return await supabase
            .from('eventos_reunion')
            .insert([payload])
            .select()
            .single()
        }
      }

      // Intentar primero con todas las columnas (incluyendo programa de asamblea y lugar)
      res = await intentarGuardar(payloadConColumnas)

      // Si falla porque la columna lugar aún no existe en BD, reintentar sin ella
      if (res.error && res.error.message?.includes('column') && /\blugar\b/i.test(res.error.message)) {
        console.warn('[useEventosReunion] Columna lugar no encontrada en DB, usando fallback')
        res = await intentarGuardar(payloadSinLugar)
      }

      // Si falla porque las columnas de programa aún no existen en BD, reintentar sin ellas
      if (
        res.error &&
        res.error.message?.includes('column') &&
        /(subtipo_evento|programa_asamblea_id|datos_programa|lugar)/i.test(res.error.message)
      ) {
        console.warn('[useEventosReunion] Columnas de programa de asamblea no encontradas en DB, usando fallback')
        res = await intentarGuardar(payloadSinPrograma)
      }

      // Si falla por columna visitante no encontrada en BD (migración no ejecutada aún), reintentar sin columnas
      if (res.error && res.error.message?.includes('column') && res.error.message?.includes('visitante')) {
        console.warn('[useEventosReunion] Columnas nuevas no encontradas en DB, usando fallback en descripcion')
        res = await intentarGuardar(payloadSinColumnas)
      }

      if (res.error) throw res.error

      await fetchEventos()
      return { ok: true, data: res.data }
    } catch (err) {
      console.error('[useEventosReunion] Error guardando evento:', err)
      setError(err?.message || 'Error al guardar evento')
      return { ok: false, error: err }
    } finally {
      setSaving(false)
    }
  }, [fetchEventos])

  const eliminarEvento = useCallback(async (id) => {
    setSaving(true)
    setError(null)
    try {
      const { error: delErr } = await supabase
        .from('eventos_reunion')
        .delete()
        .eq('id', id)

      if (delErr) throw delErr

      await fetchEventos()
      return { ok: true }
    } catch (err) {
      console.error('[useEventosReunion] Error eliminando evento:', err)
      setError(err?.message || 'Error al eliminar evento')
      return { ok: false, error: err }
    } finally {
      setSaving(false)
    }
  }, [fetchEventos])

  return {
    eventos,
    loading,
    saving,
    error,
    recargar: fetchEventos,
    guardarEvento,
    eliminarEvento,
  }
}
