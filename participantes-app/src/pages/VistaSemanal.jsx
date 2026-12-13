import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react'
import { lazyWithRetry } from '../lib/chunkRecovery'
import { useNavigate } from 'react-router-dom'
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileDown,
  BookOpen,
  Music,
  RotateCcw,
  Clock,
  Sparkles,
  AlertCircle,
  Copy,
  Check,
  Printer,
  Search,
  X,
  Briefcase,
  ArrowRight,
  ShieldCheck,
  MessageSquareText,
  FileText,
  Filter,
} from 'lucide-react'
import {
  usePersonasQuery,
  useParticipacionesQuery,
  useSemanasQuery,
  usePartesQuery,
  useAsignacionesQuery,
} from '../core/queries/useAppQueries'
import { invalidateAppQueries, QUERY_KEYS } from '../core/queryClient'
import {
  formatFechaLegible,
  formatRangoSemanaPrograma,
  getHoyLocalIso,
  getImpactoEventoSemana,
  MESES,
  MESES_ABBR,
} from '../lib/fechas'
import {
  buildSemanasConParticipaciones,
  buildPartesVirtualesDeSemana,
} from '../lib/semanasFallback'
import {
  SECCION_LABEL,
  TIPO_LABEL,
  TIPO_COLOR,
  ESTADO_REVISION_META,
  normalizarEstadoRevision,
  calcularEstadoSemana,
  getEventoParaSemana,
} from '../lib/conflictosRotacion'
import { mapearHorariosPartesSemana } from '../lib/horarios'
import { generarResumenTextoSemana } from '../lib/semanalResumen'
import { useToast } from '../hooks/useToast'
import { useEventosReunion } from '../hooks/useEventosReunion'
import { useConfiguracion } from '../hooks/useConfiguracion'
import Toast from '../components/Toast'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { EmptyState } from '../components/ui/EmptyState'
import { SkeletonBlock } from '../components/Skeleton'

const S140Vista = lazyWithRetry(() => import('../components/S140Vista'))

const SECCIONES_ORDEN = ['APERTURA', 'TB', 'SMT', 'VC', 'CIERRE']

const SECCION_FILTROS = [
  { id: 'ALL', label: 'Todas' },
  { id: 'APERTURA', label: 'Apertura' },
  { id: 'TB', label: 'Tesoros' },
  { id: 'SMT', label: 'SMT' },
  { id: 'VC', label: 'Vida Cristiana' },
  { id: 'CIERRE', label: 'Cierre' },
]

const SECCION_DOT = {
  APERTURA: 'bg-zinc-400 dark:bg-zinc-500',
  TB: 'bg-teal-500',
  SMT: 'bg-amber-500',
  VC: 'bg-rose-500',
  CIERRE: 'bg-zinc-400 dark:bg-zinc-500',
}

const TIPOS_SOLO_VISUAL = ['SMT_VACIO', 'ORACION', 'CONCLU']

function isEditableKeyboardTarget(target) {
  if (!target) return false
  const tag = target.tagName?.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  )
}

function getSemanaYear(s) {
  if (s?.anio) return String(s.anio)
  if (s?.fecha_inicio) return String(s.fecha_inicio).slice(0, 4)
  return ''
}

function getSemanaMonth(s) {
  if (s?.mes && MESES.includes(s.mes)) return s.mes
  if (s?.fecha_inicio) {
    const dt = new Date(String(s.fecha_inicio).slice(0, 10) + 'T12:00:00')
    if (!Number.isNaN(dt.getTime())) return MESES[dt.getMonth()] || ''
  }
  return ''
}

function formatPillRango(fechaInicio, fechaFin) {
  const ini = String(fechaInicio || '').slice(0, 10)
  const fin = String(fechaFin || '').slice(0, 10)
  if (!ini || !fin) return 'Semana'
  const [, m1, d1] = ini.split('-').map(Number)
  const [, m2, d2] = fin.split('-').map(Number)
  if (!m1 || !d1 || !m2 || !d2) return `${ini} - ${fin}`
  if (m1 === m2) return `${d1}–${d2} ${MESES_ABBR[m1 - 1] || ''}`
  return `${d1} ${MESES_ABBR[m1 - 1] || ''}–${d2} ${MESES_ABBR[m2 - 1] || ''}`
}

function getInitials(nombre = '') {
  return (
    String(nombre)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0]?.toUpperCase() || '')
      .join('') || '?'
  )
}

function SkeletonSemanaRework() {
  return (
    <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs animate-fade-in">
      <div className="p-4 sm:p-5 bg-surface-alt/60 border-b border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <SkeletonBlock className="h-5 w-56 rounded-md" />
          <SkeletonBlock className="h-3.5 w-40 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-8 w-28 rounded-lg" />
          <SkeletonBlock className="h-8 w-28 rounded-lg" />
          <SkeletonBlock className="h-8 w-36 rounded-lg" />
        </div>
      </div>
      <div className="p-5 space-y-4">
        {[1, 2, 3, 4].map(i => (
          <SkeletonBlock key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    </div>
  )
}

export default function VistaSemanal({
  onNavigate,
  initialSemanaId = null,
  onClearInitialSemana,
}) {
  const navigate = useNavigate()
  const { config } = useConfiguracion()
  const { eventos } = useEventosReunion()
  const { toast, success, error: toastError } = useToast()

  const {
    data: semanas = [],
    isLoading: loadingSem,
    error: errSem,
  } = useSemanasQuery()
  const {
    data: partes = [],
    isLoading: loadingPar,
    error: errPar,
  } = usePartesQuery()
  const {
    data: asignaciones = [],
    isLoading: loadingAsi,
    error: errAsi,
  } = useAsignacionesQuery()
  const {
    data: personas = [],
    isLoading: loadingPer,
    error: errPer,
  } = usePersonasQuery()
  const {
    data: participaciones = [],
    isLoading: loadingPart,
    error: errPart,
  } = useParticipacionesQuery()

  const loading = loadingSem || loadingPar || loadingAsi || loadingPer || loadingPart
  const fetchError =
    errSem?.message ||
    errPar?.message ||
    errAsi?.message ||
    errPer?.message ||
    errPart?.message ||
    null

  const congregacion = config?.nombreCongregacion || 'Congregación del Recreo'
  const hoyIso = getHoyLocalIso()

  const [selectedYear, setSelectedYear] = useState('')
  const [selectedMonth, setSelectedMonth] = useState('')
  const [selectedSemanaId, setSelectedSemanaId] = useState(null)
  const [vistaModo, setVistaModo] = useState('agenda') // 'agenda' | 's140'
  const [seccionFiltro, setSeccionFiltro] = useState('ALL')
  const [busquedaParte, setBusquedaParte] = useState('')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [exportingDocx, setExportingDocx] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [buildDatosFn, setBuildDatosFn] = useState(null)

  const [isTransitioning, setIsTransitioning] = useState(false)
  const transitionTimer = useRef(null)
  const copyTimer = useRef(null)

  const triggerTransition = useCallback(() => {
    setIsTransitioning(true)
    if (transitionTimer.current) clearTimeout(transitionTimer.current)
    transitionTimer.current = setTimeout(() => {
      setIsTransitioning(false)
    }, 150)
  }, [])

  useEffect(() => {
    return () => {
      if (transitionTimer.current) clearTimeout(transitionTimer.current)
      if (copyTimer.current) clearTimeout(copyTimer.current)
    }
  }, [])

  const fetchData = useCallback(() => {
    invalidateAppQueries([
      QUERY_KEYS.programaSemanas,
      QUERY_KEYS.programaPartes,
      QUERY_KEYS.programaAsignaciones,
      QUERY_KEYS.personas,
      QUERY_KEYS.participaciones,
    ])
  }, [])

  const semanasUnificadas = useMemo(
    () => buildSemanasConParticipaciones(semanas, participaciones),
    [semanas, participaciones]
  )

  const semanasOrdenadas = useMemo(() => {
    return [...semanasUnificadas].sort((a, b) =>
      String(a.fecha_inicio || a.fecha_fin || '')
        .slice(0, 10)
        .localeCompare(String(b.fecha_inicio || b.fecha_fin || '').slice(0, 10))
    )
  }, [semanasUnificadas])

  const semanaActualHoy = useMemo(() => {
    return (
      semanasOrdenadas.find(s => {
        const ini = String(s.fecha_inicio || '').slice(0, 10)
        const fin = String(s.fecha_fin || '').slice(0, 10)
        return Boolean(ini && fin && hoyIso >= ini && hoyIso <= fin)
      }) || null
    )
  }, [semanasOrdenadas, hoyIso])

  const aniosDisponibles = useMemo(() => {
    const yearsSet = new Set()
    semanasUnificadas.forEach(s => {
      const y = getSemanaYear(s)
      if (y) yearsSet.add(y)
    })
    if (yearsSet.size === 0) yearsSet.add(String(new Date().getFullYear()))
    return Array.from(yearsSet).sort((a, b) => Number(b) - Number(a))
  }, [semanasUnificadas])

  const initialTargetSemana = useMemo(() => {
    if (!initialSemanaId) return null
    return semanasUnificadas.find(s => s.id === initialSemanaId) || null
  }, [initialSemanaId, semanasUnificadas])

  const activeYear = useMemo(() => {
    if (selectedYear && aniosDisponibles.includes(selectedYear)) {
      return selectedYear
    }
    if (initialTargetSemana) {
      const y = getSemanaYear(initialTargetSemana)
      if (y && aniosDisponibles.includes(y)) return y
    }
    const currentYearStr = String(config?.anioEnCurso || new Date().getFullYear())
    if (aniosDisponibles.includes(currentYearStr)) return currentYearStr
    return aniosDisponibles[0] || ''
  }, [selectedYear, aniosDisponibles, initialTargetSemana, config?.anioEnCurso])

  const mesesDisponibles = useMemo(() => {
    if (!activeYear) return []
    const monthsSet = new Set()
    semanasUnificadas.forEach(s => {
      if (getSemanaYear(s) === String(activeYear)) {
        const m = getSemanaMonth(s)
        if (m) monthsSet.add(m)
      }
    })
    return MESES.filter(m => monthsSet.has(m))
  }, [semanasUnificadas, activeYear])

  const activeMonth = useMemo(() => {
    if (selectedMonth && mesesDisponibles.includes(selectedMonth)) {
      return selectedMonth
    }
    if (initialTargetSemana) {
      const m = getSemanaMonth(initialTargetSemana)
      if (m && mesesDisponibles.includes(m)) return m
    }
    const currentMonthName = MESES[new Date().getMonth()]
    if (mesesDisponibles.includes(currentMonthName)) return currentMonthName
    return mesesDisponibles[0] || ''
  }, [selectedMonth, mesesDisponibles, initialTargetSemana])

  const semanasFiltradas = useMemo(() => {
    if (!activeYear || !activeMonth) return []
    return semanasOrdenadas.filter(
      s => getSemanaYear(s) === String(activeYear) && getSemanaMonth(s) === activeMonth
    )
  }, [semanasOrdenadas, activeYear, activeMonth])

  const activeSemanaId = useMemo(() => {
    if (semanasFiltradas.length === 0) return null
    if (selectedSemanaId && semanasFiltradas.some(s => s.id === selectedSemanaId)) {
      return selectedSemanaId
    }
    if (initialTargetSemana && semanasFiltradas.some(s => s.id === initialTargetSemana.id)) {
      return initialTargetSemana.id
    }
    const matchHoy = semanasFiltradas.find(s => {
      const ini = String(s.fecha_inicio || '').slice(0, 10)
      const fin = String(s.fecha_fin || '').slice(0, 10)
      return hoyIso >= ini && hoyIso <= fin
    })
    return (matchHoy || semanasFiltradas[0]).id
  }, [semanasFiltradas, selectedSemanaId, initialTargetSemana, hoyIso])

  const semanaActiva = useMemo(() => {
    return semanasUnificadas.find(s => s.id === activeSemanaId) || null
  }, [semanasUnificadas, activeSemanaId])

  const activeIndexGlobal = useMemo(
    () => semanasOrdenadas.findIndex(s => s.id === activeSemanaId),
    [semanasOrdenadas, activeSemanaId]
  )

  const activeIndexMes = useMemo(
    () => semanasFiltradas.findIndex(s => s.id === activeSemanaId),
    [semanasFiltradas, activeSemanaId]
  )

  const irASemana = useCallback(
    target => {
      if (!target) return
      const year = getSemanaYear(target)
      const month = getSemanaMonth(target)
      triggerTransition()
      if (initialSemanaId) onClearInitialSemana?.()
      if (year) setSelectedYear(year)
      if (month) setSelectedMonth(month)
      setSelectedSemanaId(target.id)
    },
    [triggerTransition, initialSemanaId, onClearInitialSemana]
  )

  const handlePrevWeek = useCallback(() => {
    if (activeIndexGlobal > 0) irASemana(semanasOrdenadas[activeIndexGlobal - 1])
  }, [activeIndexGlobal, semanasOrdenadas, irASemana])

  const handleNextWeek = useCallback(() => {
    if (activeIndexGlobal >= 0 && activeIndexGlobal < semanasOrdenadas.length - 1) {
      irASemana(semanasOrdenadas[activeIndexGlobal + 1])
    }
  }, [activeIndexGlobal, semanasOrdenadas, irASemana])

  // Atajo Alt + ← / → para navegar entre semanas sin interferir con inputs
  useEffect(() => {
    function handleKeyDown(e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (isEditableKeyboardTarget(e.target)) return
      if (e.key === 'ArrowLeft' && activeIndexGlobal > 0) {
        e.preventDefault()
        handlePrevWeek()
      } else if (
        e.key === 'ArrowRight' &&
        activeIndexGlobal >= 0 &&
        activeIndexGlobal < semanasOrdenadas.length - 1
      ) {
        e.preventDefault()
        handleNextWeek()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeIndexGlobal, semanasOrdenadas.length, handlePrevWeek, handleNextWeek])

  const virtualSemanaData = useMemo(
    () => (semanaActiva?.isVirtual ? buildPartesVirtualesDeSemana(semanaActiva) : null),
    [semanaActiva]
  )

  const partesSemanaActiva = useMemo(() => {
    if (!semanaActiva) return []
    if (virtualSemanaData) return virtualSemanaData.partes
    return partes
      .filter(p => p.semana_id === semanaActiva.id)
      .sort((a, b) => (a.numero_parte || 0) - (b.numero_parte || 0))
  }, [partes, semanaActiva, virtualSemanaData])

  const asignacionesActivas = useMemo(
    () => (virtualSemanaData ? virtualSemanaData.asignaciones : asignaciones),
    [virtualSemanaData, asignaciones]
  )

  const eventoSemana = useMemo(
    () => (semanaActiva ? getEventoParaSemana(semanaActiva, eventos) : null),
    [semanaActiva, eventos]
  )

  const impactoSemana = useMemo(() => {
    if (!semanaActiva) return null
    return getImpactoEventoSemana(
      semanaActiva,
      eventos,
      config?.diaReunionEntreSemana,
      config?.diaReunionFinSemana
    )
  }, [semanaActiva, eventos, config])

  const mapaHoras = useMemo(() => {
    if (!semanaActiva || partesSemanaActiva.length === 0) return {}
    return mapearHorariosPartesSemana(
      {
        ...semanaActiva,
        hora_efectiva: impactoSemana?.horaEfectiva,
      },
      partesSemanaActiva,
      config
    )
  }, [semanaActiva, partesSemanaActiva, impactoSemana?.horaEfectiva, config])

  const presidentePersona = useMemo(() => {
    const parteP = partesSemanaActiva.find(p => p.tipo_asignacion === 'P')
    if (!parteP) return null
    const asigP = asignacionesActivas.find(
      a => a.parte_id === parteP.id && a.rol === 'principal'
    )
    if (!asigP?.clave) return null
    return personas.find(p => p.clave === asigP.clave) || null
  }, [partesSemanaActiva, asignacionesActivas, personas])

  // Cálculo unificado de estado de la semana activa
  const estadoSemana = useMemo(() => {
    if (!semanaActiva) {
      return {
        texto: 'Sin datos',
        variant: 'neutral',
        total: 0,
        asignadas: 0,
        confirmadas: 0,
        pct: 0,
      }
    }

    if (impactoSemana?.cancelaEntreSemana) {
      return {
        texto: impactoSemana.esAsamblea
          ? impactoSemana.evento?.tipo_evento === 'asamblea_regional'
            ? 'Asamblea Regional'
            : 'Asamblea de Circuito'
          : 'Reunión cancelada',
        variant: 'purple',
        total: 0,
        asignadas: 0,
        confirmadas: 0,
        pct: 100,
        cancelaEntreSemana: true,
      }
    }

    if (semanaActiva.isVirtual) {
      const partesContables = partesSemanaActiva.filter(
        p => !TIPOS_SOLO_VISUAL.includes(p.tipo_asignacion)
      )
      return {
        texto: 'Registros (sin EPUB)',
        variant: 'info',
        total: partesContables.length,
        asignadas: partesContables.length,
        confirmadas: partesContables.length,
        pct: partesContables.length > 0 ? 100 : 0,
      }
    }

    const calc = calcularEstadoSemana(
      semanaActiva,
      partesSemanaActiva,
      asignacionesActivas,
      [],
      eventos,
      config,
      personas
    )

    if (calc.totalPartes === 0) {
      return {
        texto: 'Sin datos',
        variant: 'neutral',
        total: 0,
        asignadas: 0,
        confirmadas: 0,
        pct: 0,
      }
    }

    if (calc.asignadas === calc.totalPartes) {
      return {
        texto: 'Completa',
        variant: 'success',
        total: calc.totalPartes,
        asignadas: calc.asignadas,
        confirmadas: calc.confirmadas,
        pct: calc.pct,
      }
    }
    if (calc.asignadas > 0) {
      return {
        texto: 'Parcial',
        variant: 'warning',
        total: calc.totalPartes,
        asignadas: calc.asignadas,
        confirmadas: calc.confirmadas,
        pct: calc.pct,
      }
    }
    return {
      texto: 'Sin asignar',
      variant: 'neutral',
      total: calc.totalPartes,
      asignadas: 0,
      confirmadas: 0,
      pct: 0,
    }
  }, [semanaActiva, partesSemanaActiva, asignacionesActivas, impactoSemana, eventos, config, personas])

  // Metadatos rápidos de cada semana del mes para la tira superior (Week Pill Strip)
  const pillsMes = useMemo(() => {
    return semanasFiltradas.map(sem => {
      const ini = String(sem.fecha_inicio || '').slice(0, 10)
      const fin = String(sem.fecha_fin || '').slice(0, 10)
      const esHoy = Boolean(ini && fin && hoyIso >= ini && hoyIso <= fin)
      let dotClass = 'bg-zinc-400'
      let estadoTooltip = 'Sin asignar'

      if (sem.isVirtual) {
        dotClass = 'bg-sky-500'
        estadoTooltip = 'Registros sin EPUB'
      } else {
        const partesSem = partes.filter(p => p.semana_id === sem.id)
        const calc = calcularEstadoSemana(
          sem,
          partesSem,
          asignaciones,
          [],
          eventos,
          config,
          personas
        )
        if (calc.esCancelada) {
          dotClass = 'bg-purple-500'
          estadoTooltip = 'Sin reunión ordinaria'
        } else if (calc.estadoRevision === 'verificada' || calc.esCompleta) {
          dotClass = 'bg-emerald-500'
          estadoTooltip =
            calc.estadoRevision === 'verificada'
              ? 'Verificada'
              : `${calc.asignadas}/${calc.totalPartes} asignadas`
        } else if (calc.asignadas > 0) {
          dotClass = 'bg-amber-500'
          estadoTooltip = `${calc.asignadas}/${calc.totalPartes} asignadas`
        }
      }

      return {
        id: sem.id,
        semana: sem,
        label: formatPillRango(sem.fecha_inicio, sem.fecha_fin),
        esHoy,
        dotClass,
        estadoTooltip,
      }
    })
  }, [semanasFiltradas, hoyIso, partes, asignaciones, eventos, config, personas])

  // Cargar módulo S-140 bajo demanda la primera vez que se abre la pestaña 's140'
  useEffect(() => {
    let cancelled = false
    if (vistaModo !== 's140' || buildDatosFn) return undefined
    import('../lib/generarS140')
      .then(({ buildDatosDesdeSupabase }) => {
        if (!cancelled) {
          setBuildDatosFn(() => buildDatosDesdeSupabase)
        }
      })
      .catch(err => {
        console.error('[VistaSemanal] Error cargando generador S-140:', err)
      })
    return () => {
      cancelled = true
    }
  }, [vistaModo, buildDatosFn])

  const s140PreviewData = useMemo(() => {
    if (vistaModo !== 's140' || !buildDatosFn || !semanaActiva || semanaActiva.isVirtual) {
      return null
    }
    return buildDatosFn([semanaActiva], partes, asignaciones, personas, eventos, config)
  }, [vistaModo, buildDatosFn, semanaActiva, partes, asignaciones, personas, eventos, config])

  async function handleCopiarResumen() {
    if (!semanaActiva) return
    try {
      const texto = generarResumenTextoSemana({
        semana: semanaActiva,
        partes: partesSemanaActiva,
        asignaciones: asignacionesActivas,
        personas,
        eventos,
        config,
      })
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto)
      }
      setCopiado(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopiado(false), 2000)
      success('Resumen de la semana copiado al portapapeles.')
    } catch (err) {
      console.error(err)
      toastError('No se pudo copiar al portapapeles.')
    }
  }

  async function handleAbrirPrintPreview() {
    if (!semanaActiva || semanaActiva.isVirtual) return
    try {
      const { buildDatosDesdeSupabase } = await import('../lib/generarS140')
      const semanasData = buildDatosDesdeSupabase(
        [semanaActiva],
        partes,
        asignaciones,
        personas,
        eventos,
        config
      )
      navigate('/s140-preview', {
        state: {
          semanas: semanasData,
          congregacion,
        },
      })
    } catch (err) {
      console.error(err)
      toastError('No se pudo abrir la vista previa de impresión.')
    }
  }

  async function handleExportarS140Semana() {
    if (!semanaActiva || semanaActiva.isVirtual) return
    setExportingDocx(true)
    try {
      const { generarYDescargarS140, buildDatosDesdeSupabase } = await import(
        '../lib/generarS140'
      )
      const semanasNorm = buildDatosDesdeSupabase(
        [semanaActiva],
        partes,
        asignaciones,
        personas,
        eventos,
        config
      )
      await generarYDescargarS140({
        congregacion,
        semanas: semanasNorm,
        config,
      })
      success(
        `S-140 exportado para la semana del ${formatFechaLegible(semanaActiva.fecha_inicio)}.`
      )
    } catch (err) {
      console.error(err)
      toastError('Error al exportar S-140: ' + err.message)
    } finally {
      setExportingDocx(false)
    }
  }

  // Filtrar partes visibles dentro del modo Agenda
  const partesFiltradasPorSeccion = useMemo(() => {
    const q = busquedaParte.trim().toLowerCase()
    const esVisita = Boolean(impactoSemana?.esVisita)
    const mapa = new Map()

    for (const sec of SECCIONES_ORDEN) {
      if (seccionFiltro !== 'ALL' && seccionFiltro !== sec) continue
      const lista = partesSemanaActiva.filter(parte => {
        if (parte.seccion !== sec) return false
        if (parte.tipo_asignacion === 'SMT_VACIO') return false

        const asigP = asignacionesActivas.find(
          a => a.parte_id === parte.id && a.rol === 'principal'
        )
        const asigA = asignacionesActivas.find(
          a => a.parte_id === parte.id && a.rol === 'ayudante'
        )
        const personaP = personas.find(p => p.clave === asigP?.clave)
        const personaA = personas.find(p => p.clave === asigA?.clave)
        const isSoloVisual = TIPOS_SOLO_VISUAL.includes(parte.tipo_asignacion)
        const cubiertaPorVisita =
          esVisita &&
          (parte.tipo_asignacion === 'EBC_CON' ||
            parte.tipo_asignacion === 'LEBC' ||
            ((parte.tipo_asignacion === 'ORACION_C' || parte.tipo_asignacion === 'OC') &&
              impactoSemana?.oracionVisitante !== false))

        if (soloPendientes) {
          if (isSoloVisual || cubiertaPorVisita) return false
          const faltaPrincipal = !asigP?.clave
          const sinConfirmar = Boolean(asigP?.clave && !asigP.confirmado)
          const faltaAyudante = Boolean(parte.requiere_ayudante && !asigA?.clave)
          if (!faltaPrincipal && !sinConfirmar && !faltaAyudante) return false
        }

        if (q) {
          const textoParte = `${parte.titulo || ''} ${TIPO_LABEL[parte.tipo_asignacion] || ''} ${
            personaP?.nombre || ''
          } ${personaA?.nombre || ''} ${
            cubiertaPorVisita ? impactoSemana?.nombreVisitante || '' : ''
          }`.toLowerCase()
          if (!textoParte.includes(q)) return false
        }

        return true
      })

      if (lista.length > 0) mapa.set(sec, lista)
    }

    return mapa
  }, [
    partesSemanaActiva,
    seccionFiltro,
    busquedaParte,
    soloPendientes,
    asignacionesActivas,
    personas,
    impactoSemana,
  ])

  const estadoRevisionMeta =
    ESTADO_REVISION_META[normalizarEstadoRevision(semanaActiva?.estado_revision)] ||
    ESTADO_REVISION_META.borrador

  const estaEnSemanaActual = Boolean(
    semanaActualHoy && semanaActiva && semanaActualHoy.id === semanaActiva.id
  )

  if (loading) {
    return (
      <div className="space-y-5 max-w-7xl mx-auto pb-12">
        <div className="space-y-2">
          <SkeletonBlock className="h-8 w-56 rounded-lg" />
          <SkeletonBlock className="h-4 w-96 rounded-md" />
        </div>
        <SkeletonBlock className="h-24 rounded-2xl" />
        <SkeletonSemanaRework />
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 bg-surface border border-border rounded-2xl max-w-lg mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-text1">Error al cargar la vista semanal</h3>
        <p className="text-xs text-text3 font-mono">{fetchError}</p>
        <Button variant="outline" size="sm" icon={RotateCcw} onClick={fetchData}>
          Reintentar
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-14">
      <Toast toast={toast} />

      {/* ── CABECERA COMPACTA ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl font-medium tracking-tight text-text1">
              Vista Semanal
            </h1>
            <Badge variant="neutral" size="sm">
              Consulta ágil S-140
            </Badge>
          </div>
          <p className="text-xs text-text2 mt-1">
            Revisa horarios, participantes, comparte el resumen por texto o imprime la hoja S-140 sin cambiar de pantalla.
          </p>
        </div>

        {/* Toggle rápido Agenda / Hoja S-140 */}
        <div className="inline-flex rounded-lg border border-border p-0.5 bg-surface-alt self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setVistaModo('agenda')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              vistaModo === 'agenda'
                ? 'bg-surface text-text1 shadow-2xs'
                : 'text-text3 hover:text-text1'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Agenda</span>
          </button>
          <button
            type="button"
            onClick={() => setVistaModo('s140')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              vistaModo === 's140'
                ? 'bg-surface text-text1 shadow-2xs'
                : 'text-text3 hover:text-text1'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Hoja S-140</span>
          </button>
        </div>
      </div>

      {/* ── CONTROLES TEMPORALES + TIRA DE SEMANAS DEL MES ── */}
      <div className="rounded-2xl bg-surface border border-border shadow-2xs overflow-hidden">
        <div className="p-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Izquierda: Año, Mes y salto rápido a Hoy */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-24 shrink-0">
              <Select
                value={activeYear}
                onChange={e => {
                  triggerTransition()
                  if (initialSemanaId) onClearInitialSemana?.()
                  setSelectedYear(e.target.value)
                  setSelectedMonth('')
                  setSelectedSemanaId(null)
                }}
                size="sm"
                aria-label="Seleccionar año"
              >
                {aniosDisponibles.map(y => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-36 shrink-0">
              <Select
                value={activeMonth}
                onChange={e => {
                  triggerTransition()
                  if (initialSemanaId) onClearInitialSemana?.()
                  setSelectedMonth(e.target.value)
                  setSelectedSemanaId(null)
                }}
                size="sm"
                disabled={mesesDisponibles.length === 0}
                aria-label="Seleccionar mes"
              >
                {mesesDisponibles.map(m => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>

            {semanaActualHoy && (
              <Button
                variant={estaEnSemanaActual ? 'secondary' : 'outline'}
                size="sm"
                disabled={estaEnSemanaActual}
                onClick={() => irASemana(semanaActualHoy)}
                title="Ir a la semana actual"
              >
                Esta semana
              </Button>
            )}
          </div>

          {/* Derecha: Navegación secuencial con teclado */}
          <div className="flex items-center gap-2 justify-between sm:justify-end">
            <span className="hidden xl:inline text-[11px] font-mono text-text3 mr-1">
              Alt + ← / →
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                icon={ChevronLeft}
                disabled={activeIndexGlobal <= 0}
                onClick={handlePrevWeek}
                aria-label="Semana anterior"
              >
                Anterior
              </Button>
              <Button
                variant="secondary"
                size="sm"
                iconRight={ChevronRight}
                disabled={
                  activeIndexGlobal < 0 ||
                  activeIndexGlobal >= semanasOrdenadas.length - 1
                }
                onClick={handleNextWeek}
                aria-label="Semana siguiente"
              >
                Siguiente
              </Button>
            </div>
          </div>
        </div>

        {/* Nivel 2: Tira de píldoras semanales del mes */}
        {pillsMes.length > 0 && (
          <div className="px-3.5 sm:px-5 py-2.5 bg-surface-alt/45 border-t border-border/70 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-mono uppercase tracking-wider text-text3 shrink-0 mr-1">
              {activeMonth}:
            </span>
            {pillsMes.map(pill => {
              const isSelected = pill.id === activeSemanaId
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => irASemana(pill.semana)}
                  title={pill.estadoTooltip}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-accent-muted-bg border-accent-muted-border text-text1 shadow-2xs'
                      : 'bg-surface border-border text-text2 hover:text-text1 hover:bg-surface-alt'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${pill.dotClass}`} />
                  <span className="whitespace-nowrap">{pill.label}</span>
                  {pill.esHoy && (
                    <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      Hoy
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* ── CUERPO PRINCIPAL ── */}
      {isTransitioning ? (
        <SkeletonSemanaRework />
      ) : !semanaActiva || partesSemanaActiva.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl py-12 px-6 shadow-2xs">
          <EmptyState
            icon={CalendarDays}
            title="No hay datos para la semana seleccionada"
            description="No se encontraron partes o registros para este periodo. Puedes importar la guía EPUB del mes en Programa S-140."
            action={
              <Button
                variant="accent"
                size="sm"
                icon={Sparkles}
                onClick={() => onNavigate?.('programa')}
              >
                Ir a Programa S-140
              </Button>
            }
          />
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs">
          {/* ── CABECERA DE LA SEMANA + ACCIONES RÁPIDAS AL FRENTE ── */}
          <div className="p-4 sm:p-5 bg-surface-alt/60 border-b border-border/80 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
              {/* Info principal de la semana */}
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-lg sm:text-xl font-medium text-text1 tracking-tight">
                    Semana del{' '}
                    {formatRangoSemanaPrograma(
                      semanaActiva.fecha_inicio,
                      semanaActiva.fecha_fin
                    )}
                  </h2>

                  <Badge variant={estadoSemana.variant} size="xs" dot>
                    {estadoSemana.texto}
                  </Badge>

                  {!semanaActiva.isVirtual && (
                    <Badge variant={estadoRevisionMeta.badgeVariant} size="xs">
                      <ShieldCheck className="w-3 h-3" />
                      {estadoRevisionMeta.label}
                    </Badge>
                  )}

                  {activeIndexMes >= 0 && (
                    <span className="font-mono text-[11px] text-text3">
                      ({activeIndexMes + 1}/{semanasFiltradas.length} en {activeMonth})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap text-xs text-text2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-text3">
                    <BookOpen className="w-3.5 h-3.5" />
                    {semanaActiva.capitulo_biblico || 'Lectura semanal'}
                  </span>

                  {!impactoSemana?.cancelaEntreSemana &&
                    [
                      { label: 'Ap.', num: semanaActiva.cancion_apertura },
                      { label: 'VC', num: semanaActiva.cancion_vc },
                      { label: 'Ci.', num: semanaActiva.cancion_cierre },
                    ]
                      .filter(c => c.num)
                      .map((c, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 font-mono text-[11px] bg-surface text-text2 px-2 py-0.5 rounded-md border border-border"
                        >
                          <Music className="w-3 h-3 text-text3" />
                          <span>
                            {c.label} <strong className="text-text1">{c.num}</strong>
                          </span>
                        </span>
                      ))}
                </div>
              </div>

              {/* Barra de acciones ágil (sin scroll hasta el footer) */}
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={copiado ? Check : Copy}
                  onClick={handleCopiarResumen}
                  title="Copiar resumen formateado para WhatsApp o correo"
                >
                  {copiado ? 'Copiado' : 'Copiar resumen'}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  icon={Printer}
                  disabled={Boolean(semanaActiva.isVirtual)}
                  onClick={handleAbrirPrintPreview}
                  title={
                    semanaActiva.isVirtual
                      ? 'Requiere guía EPUB para imprimir el S-140 oficial'
                      : 'Abrir vista previa de impresión / PDF'
                  }
                >
                  Imprimir / PDF
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  icon={FileDown}
                  loading={exportingDocx}
                  disabled={
                    Boolean(semanaActiva.isVirtual) ||
                    (!impactoSemana?.cancelaEntreSemana && estadoSemana.confirmadas === 0)
                  }
                  onClick={handleExportarS140Semana}
                  title={
                    semanaActiva.isVirtual
                      ? 'Requiere importar el archivo EPUB del mes para exportar .docx'
                      : 'Descargar S-140 oficial en Word (.docx)'
                  }
                >
                  Exportar .docx
                </Button>

                <Button
                  variant="accent"
                  size="sm"
                  icon={Sparkles}
                  iconRight={ArrowRight}
                  onClick={() =>
                    onNavigate?.(
                      'programa',
                      semanaActiva.isVirtual ? undefined : { semanaId: semanaActiva.id }
                    )
                  }
                >
                  Editar en Programa
                </Button>
              </div>
            </div>

            {/* Barra compacta de cobertura + Nota de revisión */}
            {!impactoSemana?.cancelaEntreSemana && estadoSemana.total > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-full max-w-xs h-1.5 rounded-full bg-border overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        estadoSemana.asignadas === estadoSemana.total
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((estadoSemana.asignadas / estadoSemana.total) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-text2 whitespace-nowrap">
                    <strong className="text-text1">{estadoSemana.asignadas}</strong>/
                    {estadoSemana.total} asignadas ·{' '}
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {estadoSemana.confirmadas} confirmadas
                    </span>
                  </span>
                </div>

                {semanaActiva.notas_revision && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-text2 bg-surface px-2.5 py-1 rounded-lg border border-border">
                    <MessageSquareText className="w-3.5 h-3.5 text-text3 shrink-0" />
                    <span className="truncate max-w-md" title={semanaActiva.notas_revision}>
                      {semanaActiva.notas_revision}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── MODO 1: AGENDA DETALLADA ── */}
          {vistaModo === 'agenda' ? (
            impactoSemana?.cancelaEntreSemana ? (
              <div className="p-8 text-center flex flex-col items-center justify-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-800/40 flex items-center justify-center text-purple-700 dark:text-purple-300">
                  <Calendar className="w-7 h-7" />
                </div>
                <div className="max-w-md space-y-2">
                  <Badge variant="purple" size="sm">
                    {impactoSemana.esAsamblea
                      ? impactoSemana.evento?.tipo_evento === 'asamblea_regional'
                        ? 'Asamblea Regional'
                        : 'Asamblea de Circuito'
                      : 'Reunión Cancelada'}
                  </Badge>
                  <h3 className="text-lg font-semibold text-text1">
                    {impactoSemana.tituloEvento}
                  </h3>
                  {(impactoSemana.descripcion || impactoSemana.motivo) && (
                    <p className="text-xs text-text2 leading-relaxed">
                      {impactoSemana.descripcion || impactoSemana.motivo}
                    </p>
                  )}
                  <div className="pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={Calendar}
                      onClick={() => onNavigate?.('calendario')}
                    >
                      Ver en Calendario
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-5 space-y-5">
                {/* Banners contextuales de eventos */}
                {impactoSemana?.esVisita && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-xs text-emerald-950 dark:text-emerald-200">
                    <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">{impactoSemana.tituloEvento}: </span>
                      <span>{impactoSemana.nombreVisitante}</span>
                      <span className="block text-[11px] text-emerald-700 dark:text-emerald-300/90 mt-0.5">
                        El discurso de servicio de 30 min reemplaza el Estudio Bíblico de Congregación (se omite lector).
                      </span>
                    </div>
                  </div>
                )}

                {impactoSemana?.esDesplazada && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/75 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50 text-xs text-blue-900 dark:text-blue-200">
                    <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Reunión desplazada: </span>
                      <span>
                        Se celebrará el {formatFechaLegible(impactoSemana.fechaEfectiva)}
                        {impactoSemana.horaEfectiva ? ` a las ${impactoSemana.horaEfectiva} hrs` : ''}.
                      </span>
                    </div>
                  </div>
                )}

                {/* Sub-barra de filtro rápido inline */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {SECCION_FILTROS.map(f => {
                      const active = seccionFiltro === f.id
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSeccionFiltro(f.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                              : 'bg-surface-alt/60 text-text2 border-border hover:text-text1'
                          }`}
                        >
                          {f.label}
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative w-56">
                      <Input
                        size="sm"
                        icon={Search}
                        value={busquedaParte}
                        onChange={e => setBusquedaParte(e.target.value)}
                        placeholder="Buscar hermano o parte..."
                        className={busquedaParte ? 'pr-8' : ''}
                      />
                      {busquedaParte && (
                        <button
                          type="button"
                          onClick={() => setBusquedaParte('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text3 hover:text-text1 cursor-pointer"
                          aria-label="Limpiar búsqueda"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSoloPendientes(prev => !prev)}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        soloPendientes
                          ? 'bg-amber-bg text-amber border-amber/30'
                          : 'bg-surface text-text2 border-border hover:bg-surface-alt'
                      }`}
                    >
                      <Filter className="w-3.5 h-3.5" />
                      <span>Solo pendientes</span>
                    </button>
                  </div>
                </div>

                {/* Listado por sección */}
                {partesFiltradasPorSeccion.size === 0 ? (
                  <div className="py-10 text-center border border-dashed border-border rounded-xl space-y-2">
                    <p className="text-xs font-medium text-text2">
                      No hay partes que coincidan con el filtro aplicado.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSeccionFiltro('ALL')
                        setBusquedaParte('')
                        setSoloPendientes(false)
                      }}
                      className="text-xs text-accent hover:underline cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  </div>
                ) : (
                  Array.from(partesFiltradasPorSeccion.entries()).map(([sec, partesSeccion]) => (
                    <div key={sec} className="space-y-2">
                      <div className="text-[11px] font-mono font-semibold text-text2 uppercase tracking-wider pb-1.5 border-b border-border/80 flex items-center justify-between">
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${SECCION_DOT[sec] || 'bg-zinc-400'}`} />
                          <span>{SECCION_LABEL[sec]}</span>
                        </span>
                        <span className="text-[10px] font-normal text-text3">
                          {partesSeccion.length} {partesSeccion.length === 1 ? 'parte' : 'partes'}
                        </span>
                      </div>

                      <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden bg-surface-alt/30">
                        {partesSeccion.map(parte => {
                          const asigP = asignacionesActivas.find(
                            a => a.parte_id === parte.id && a.rol === 'principal'
                          )
                          const asigA = asignacionesActivas.find(
                            a => a.parte_id === parte.id && a.rol === 'ayudante'
                          )
                          const personaP = personas.find(p => p.clave === asigP?.clave)
                          const personaA = personas.find(p => p.clave === asigA?.clave)
                          const hora = mapaHoras[parte.id]

                          const esVisita = Boolean(impactoSemana?.esVisita)
                          const esOracionPropagada =
                            parte.tipo_asignacion === 'ORACION' || parte.tipo_asignacion === 'CONCLU'
                          const esEbcVisitante =
                            esVisita && parte.tipo_asignacion === 'EBC_CON'
                          const esLectorOmitido =
                            esVisita && parte.tipo_asignacion === 'LEBC'
                          const esOracionFinalVisitante =
                            esVisita &&
                            (parte.tipo_asignacion === 'ORACION_C' ||
                              parte.tipo_asignacion === 'OC') &&
                            impactoSemana?.oracionVisitante !== false

                          const isSoloVisual = TIPOS_SOLO_VISUAL.includes(parte.tipo_asignacion)
                          const isConfirmado = Boolean(asigP?.confirmado)
                          const tipoBadgeStyle =
                            TIPO_COLOR[parte.tipo_asignacion] ||
                            'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'

                          const tituloMostrar = esEbcVisitante
                            ? `Discurso de servicio (${eventoSemana?.titulo_evento || 'Visita'})`
                            : parte.titulo ||
                              TIPO_LABEL[parte.tipo_asignacion] ||
                              parte.tipo_asignacion

                          const durMostrar = esEbcVisitante ? 30 : parte.duracion_min

                          return (
                            <div
                              key={parte.id}
                              className={`p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors text-xs ${
                                esLectorOmitido
                                  ? 'opacity-55 bg-surface-alt/20'
                                  : 'hover:bg-surface-alt/70'
                              }`}
                            >
                              {/* Izquierda: Hora, Número, Tipo y Título */}
                              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                                <span className="font-mono text-[11px] font-medium text-text2 w-10 shrink-0">
                                  {hora || '—'}
                                </span>

                                <span className="font-mono text-[11px] text-text3 w-6 shrink-0">
                                  #{parte.numero_parte}
                                </span>

                                <span
                                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border shrink-0 ${tipoBadgeStyle}`}
                                >
                                  {parte.tipo_asignacion}
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`font-medium text-text1 line-clamp-2 leading-snug break-words ${
                                      esLectorOmitido ? 'line-through' : ''
                                    }`}
                                    title={tituloMostrar}
                                  >
                                    {tituloMostrar}
                                  </div>
                                  <div className="text-[11px] text-text3 font-mono mt-0.5">
                                    {TIPO_LABEL[parte.tipo_asignacion] || parte.tipo_asignacion}
                                    {durMostrar ? ` · ${durMostrar} min` : ''}
                                  </div>
                                </div>
                              </div>

                              {/* Derecha: Participante(s) interactivos + Estado */}
                              <div className="flex items-center gap-3 justify-between sm:justify-end shrink-0 pl-12 sm:pl-0">
                                {esEbcVisitante || esOracionFinalVisitante ? (
                                  <>
                                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                      {impactoSemana?.nombreVisitante || 'Orador visitante'}
                                    </span>
                                    <Badge variant="success" size="xs">
                                      Visitante
                                    </Badge>
                                  </>
                                ) : esLectorOmitido ? (
                                  <Badge variant="neutral" size="xs">
                                    Omitida por visita
                                  </Badge>
                                ) : esOracionPropagada ? (
                                  <>
                                    {presidentePersona ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onNavigate?.('personas', {
                                            personaClave: presidentePersona.clave,
                                            personaTab: 'historial',
                                          })
                                        }
                                        className="inline-flex items-center gap-2 text-xs font-medium text-text1 hover:text-accent transition-colors cursor-pointer"
                                        title="Ver historial del participante"
                                      >
                                        <span className="w-6 h-6 rounded-full bg-accent-muted-bg border border-accent-muted-border text-[10px] font-semibold text-accent flex items-center justify-center shrink-0">
                                          {getInitials(presidentePersona.nombre)}
                                        </span>
                                        <span>{presidentePersona.nombre}</span>
                                      </button>
                                    ) : (
                                      <span className="text-xs text-text3 italic">
                                        Según Presidente
                                      </span>
                                    )}
                                    <Badge variant="neutral" size="xs">
                                      Visual
                                    </Badge>
                                  </>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-2 min-w-0">
                                      {personaP && (
                                        <span className="w-6 h-6 rounded-full bg-accent-muted-bg border border-accent-muted-border text-[10px] font-semibold text-accent flex items-center justify-center shrink-0">
                                          {getInitials(personaP.nombre)}
                                        </span>
                                      )}
                                      <div className="flex flex-col items-start sm:items-end min-w-0">
                                        {personaP ? (
                                          <div className="flex items-center gap-1 flex-wrap justify-end">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onNavigate?.('personas', {
                                                  personaClave: personaP.clave,
                                                  personaTab: 'historial',
                                                })
                                              }
                                              className="text-xs font-medium text-text1 hover:text-accent hover:underline transition-colors cursor-pointer"
                                              title="Ver ficha e historial"
                                            >
                                              {personaP.nombre}
                                            </button>
                                            {personaA && (
                                              <>
                                                <span className="text-text3">y</span>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onNavigate?.('personas', {
                                                      personaClave: personaA.clave,
                                                      personaTab: 'historial',
                                                    })
                                                  }
                                                  className="text-xs font-medium text-text1 hover:text-accent hover:underline transition-colors cursor-pointer"
                                                  title="Ver ficha e historial del ayudante"
                                                >
                                                  {personaA.nombre}
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-xs text-text3 italic">
                                            — Sin asignar
                                          </span>
                                        )}
                                        {personaP && parte.requiere_ayudante && !personaA && (
                                          <span className="text-[10px] text-amber-600 dark:text-amber-400">
                                            Falta ayudante
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {!isSoloVisual ? (
                                      isConfirmado ? (
                                        <Badge variant="success" size="xs" dot>
                                          Confirmado
                                        </Badge>
                                      ) : asigP?.clave ? (
                                        <Badge variant="warning" size="xs" dot>
                                          Por confirmar
                                        </Badge>
                                      ) : (
                                        <Badge variant="neutral" size="xs">
                                          Sin asignar
                                        </Badge>
                                      )
                                    ) : (
                                      <Badge variant="neutral" size="xs">
                                        Visual
                                      </Badge>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )
          ) : semanaActiva.isVirtual ? (
            <div className="p-10">
              <EmptyState
                icon={FileText}
                title="Vista de hoja S-140 no disponible para registros sin EPUB"
                description="Esta semana proviene del historial de participaciones. Importa el archivo EPUB correspondiente en Programa para generar la hoja oficial S-140."
                action={
                  <Button
                    variant="accent"
                    size="sm"
                    icon={Sparkles}
                    onClick={() => onNavigate?.('programa')}
                  >
                    Ir a Programa S-140
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="p-4 sm:p-6 bg-surface-alt/50">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs text-text2">
                  Previsualización oficial del formulario S-140 para esta semana.
                </span>
                <Button
                  variant="outline"
                  size="xs"
                  icon={Printer}
                  onClick={handleAbrirPrintPreview}
                >
                  Pantalla completa / Imprimir
                </Button>
              </div>
              <div className="overflow-x-auto pb-2">
                <Suspense fallback={<SkeletonBlock className="h-96 w-full rounded-xl" />}>
                  {s140PreviewData ? (
                    <S140Vista
                      semanas={s140PreviewData}
                      nombreCongregacion={congregacion}
                      config={config}
                    />
                  ) : (
                    <SkeletonBlock className="h-96 w-full rounded-xl" />
                  )}
                </Suspense>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
