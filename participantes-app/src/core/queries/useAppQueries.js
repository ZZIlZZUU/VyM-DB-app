import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { getImpactoEventoSemana } from '../../lib/fechas'
import { SYSTEM_EMAIL_MARKERS_LIST } from '../../lib/auditoria'
import { parseConfigRows, CONFIG_DEFAULTS } from '../../hooks/useConfiguracion'
import { QUERY_KEYS } from '../queryClient'

const SUPABASE_PAGE_SIZE = 1000

async function fetchAllRows(buildQuery) {
  const all = []
  let from = 0
  while (true) {
    const to = from + SUPABASE_PAGE_SIZE - 1
    const { data, error } = await buildQuery().range(from, to)
    if (error) throw error
    if (!data || data.length === 0) break
    all.push(...data)
    if (data.length < SUPABASE_PAGE_SIZE) break
    from += SUPABASE_PAGE_SIZE
  }
  return all
}

export async function fetchPersonasList() {
  return fetchAllRows(() =>
    supabase.from('personas').select('*').order('nombre').order('clave')
  )
}

export async function fetchParticipacionesList() {
  return fetchAllRows(() =>
    supabase.from('participaciones').select('*').order('id', { ascending: false })
  )
}

export async function fetchSemanasList() {
  return fetchAllRows(() =>
    supabase.from('programa_semanas').select('*').order('fecha_inicio').order('id')
  )
}

export async function fetchPartesList() {
  return fetchAllRows(() =>
    supabase
      .from('programa_partes')
      .select('*')
      .order('semana_id')
      .order('numero_parte')
      .order('id')
  )
}

export async function fetchAsignacionesList() {
  return fetchAllRows(() =>
    supabase.from('programa_asignaciones').select('*').order('id')
  )
}

export async function fetchProgramaBundle() {
  const [semanas, partes, asignaciones] = await Promise.all([
    fetchSemanasList(),
    fetchPartesList(),
    fetchAsignacionesList(),
  ])

  return {
    semanas,
    partes,
    asignaciones,
  }
}

export async function fetchConfiguracionObj() {
  const { data, error } = await supabase.from('configuracion').select('clave, valor')
  if (error) throw error
  const parsed = parseConfigRows(data || [])
  try {
    localStorage.setItem('app_config_cache', JSON.stringify(parsed))
  } catch {
    // ignore storage quota errors
  }
  return parsed
}

export function usePersonasQuery(options = {}, customClient) {
  return useQuery({
    queryKey: QUERY_KEYS.personas,
    queryFn: fetchPersonasList,
    ...options,
  }, customClient)
}

export function useParticipacionesQuery(options = {}, customClient) {
  return useQuery({
    queryKey: QUERY_KEYS.participaciones,
    queryFn: fetchParticipacionesList,
    ...options,
  }, customClient)
}

export function useSemanasQuery(options = {}, customClient) {
  return useQuery({
    queryKey: QUERY_KEYS.programaSemanas,
    queryFn: fetchSemanasList,
    ...options,
  }, customClient)
}
export const useProgramaSemanasQuery = useSemanasQuery

export function usePartesQuery(options = {}, customClient) {
  return useQuery({
    queryKey: QUERY_KEYS.programaPartes,
    queryFn: fetchPartesList,
    ...options,
  }, customClient)
}
export const useProgramaPartesQuery = usePartesQuery

export function useAsignacionesQuery(options = {}, customClient) {
  return useQuery({
    queryKey: QUERY_KEYS.programaAsignaciones,
    queryFn: fetchAsignacionesList,
    ...options,
  }, customClient)
}
export const useProgramaAsignacionesQuery = useAsignacionesQuery

export function useProgramaBundleQuery(options = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.programaBundle,
    queryFn: fetchProgramaBundle,
    ...options,
  })
}

export function useConfiguracionQuery(options = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.configuracion,
    queryFn: fetchConfiguracionObj,
    initialData: () => {
      try {
        const cached = localStorage.getItem('app_config_cache')
        return cached ? { ...CONFIG_DEFAULTS, ...JSON.parse(cached) } : undefined
      } catch {
        return undefined
      }
    },
    ...options,
  })
}

/**
 * Calcula reactivamente el número de semanas pendientes reutilizando la caché de TanStack Query,
 * evitando descargar 6 tablas duplicadas en App.jsx.
 */
export function useSemanasPendientesCount(eventos = []) {
  const { data: sem = [] } = useSemanasQuery()
  const { data: partes = [] } = usePartesQuery()
  const { data: asignaciones = [] } = useAsignacionesQuery()
  const { data: participaciones = [] } = useParticipacionesQuery()
  const { data: config = CONFIG_DEFAULTS } = useConfiguracionQuery()

  return useMemo(() => {
    if (sem.length === 0) return 0

    const diaEntre = config?.diaReunionEntreSemana || 'Martes'
    const diaFin = config?.diaReunionFinSemana || 'Sábado'

    // Índice O(1) de participaciones por id para evitar .find() lineal repetido
    const historialById = new Map()
    for (const h of participaciones) {
      if (h?.id != null) historialById.set(h.id, h)
    }

    const TIPOS_SOLO_VISUAL = new Set(['SMT_VACIO', 'ORACION', 'CONCLU'])
    let pendientes = 0

    for (const s of sem) {
      const impacto = getImpactoEventoSemana(s, eventos, diaEntre, diaFin)
      if (impacto.cancelaEntreSemana) continue

      const partesSemana = partes.filter(
        p => p.semana_id === s.id && !TIPOS_SOLO_VISUAL.has(p.tipo_asignacion)
      )
      const totalPartes = partesSemana.length
      if (totalPartes === 0) continue

      const confirmadas = partesSemana.filter(p => {
        const asigP = asignaciones.find(a => a.parte_id === p.id && a.rol === 'principal')
        const asigA = asignaciones.find(a => a.parte_id === p.id && a.rol === 'ayudante')
        if (!asigP?.clave || !asigP.confirmado) return false

        const pr = asigP.participacion_id ? historialById.get(asigP.participacion_id) : null
        const ar = asigA?.participacion_id ? historialById.get(asigA.participacion_id) : null
        const pCambio = !!asigP.participacion_id && pr && pr.clave !== asigP.clave
        const aCambio = !!asigA?.participacion_id && ar && ar.clave !== asigA?.clave
        const aNuevo = p.requiere_ayudante && asigA?.clave && asigP.participacion_id && !asigA?.participacion_id
        const aRem = p.requiere_ayudante && !asigA?.clave && ar
        const necesitaRec = pCambio || aCambio || aNuevo || aRem

        return !necesitaRec
      }).length

      if (confirmadas < totalPartes) {
        pendientes++
      }
    }

    return pendientes
  }, [sem, partes, asignaciones, participaciones, config, eventos])
}

export async function fetchUsuariosList() {
  const { data, error } = await supabase
    .from('usuarios_autorizados')
    .select('*')
    .order('email')
  if (error) throw error
  return data || []
}

export function useUsuariosQuery(options = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.usuarios,
    queryFn: fetchUsuariosList,
    ...options,
  })
}

export async function fetchUsuariosAccesoEstado() {
  const { data, error } = await supabase.rpc('obtener_estado_acceso_usuarios')
  if (error) {
    const isMissingRpc =
      error.code === '42883' ||
      error.code === 'PGRST202' ||
      String(error.message || '').toLowerCase().includes('obtener_estado_acceso_usuarios')
    if (isMissingRpc) return []
    throw error
  }
  return data || []
}

export function useUsuariosAccesoEstadoQuery(options = {}) {
  return useQuery({
    queryKey: ['usuarios_estado_acceso'],
    queryFn: fetchUsuariosAccesoEstado,
    retry: false,
    ...options,
  })
}

export async function fetchUsuariosBloqueos() {
  const { data, error } = await supabase.rpc('obtener_estado_bloqueos_usuarios')
  if (error) {
    const isMissingRpc =
      error.code === '42883' ||
      error.code === 'PGRST202' ||
      String(error.message || '').toLowerCase().includes('obtener_estado_bloqueos_usuarios')
    if (isMissingRpc) return []
    throw error
  }
  return data || []
}

export function useUsuariosBloqueosQuery(options = {}) {
  return useQuery({
    queryKey: ['usuarios_bloqueos_seguridad'],
    queryFn: fetchUsuariosBloqueos,
    retry: false,
    ...options,
  })
}

export async function fetchHistorialCambios({
  operation = 'ALL',
  limit = 50,
  usuarioEmail = 'ALL',
  tabla = 'ALL',
} = {}) {
  let query = supabase
    .from('historial_cambios')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (operation && operation !== 'ALL') {
    query = query.eq('operacion', operation)
  }

  if (tabla && tabla !== 'ALL') {
    query = query.eq('tabla', tabla)
  }

  if (usuarioEmail === '__SISTEMA__') {
    const sysFilters = [
      'usuario_email.is.null',
      'usuario_email.eq.',
      ...SYSTEM_EMAIL_MARKERS_LIST.map(marker => `usuario_email.ilike.${marker}`),
    ].join(',')
    query = query.or(sysFilters)
  } else if (usuarioEmail && usuarioEmail !== 'ALL') {
    query = query.ilike('usuario_email', usuarioEmail)
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export function useHistorialCambiosQuery(
  { operation = 'ALL', limit = 50, usuarioEmail = 'ALL', tabla = 'ALL' } = {},
  options = {}
) {
  return useQuery({
    queryKey: QUERY_KEYS.historialCambios(operation, limit, usuarioEmail, tabla),
    queryFn: () => fetchHistorialCambios({ operation, limit, usuarioEmail, tabla }),
    ...options,
  })
}
