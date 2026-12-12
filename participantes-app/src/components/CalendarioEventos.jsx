import { useState, useMemo, useContext, useRef } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  List,
  Plus,
  Trash2,
  Briefcase,
  Clock,
  AlignLeft,
  Tag,
  ArrowRight,
  Eye,
  Sparkles,
  BookOpen,
  ShieldCheck,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ExternalLink,
  Loader2,
  Users,
  AlertCircle,
  MapPin,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  SUBTIPOS_ASAMBLEA_CIRCUITO,
  calcularAnioServicio,
  calcularPeriodoAsamblea,
  cargarProgramaAsamblea,
  normalizarSnapshotPrograma,
  obtenerUrlPublicaImagenAsamblea,
  getMetaSubtipoAsamblea,
  formatearHoraAsamblea12,
} from '../lib/programasAsamblea'
import {
  useSemanasQuery,
  usePartesQuery,
  useAsignacionesQuery,
  usePersonasQuery,
  useParticipacionesQuery,
} from '../core/queries/useAppQueries'
import { queryClient as fallbackQueryClient } from '../core/queryClient'
import { useConfiguracion } from '../hooks/useConfiguracion'
import { useEventosReunion } from '../hooks/useEventosReunion'
import { useToast } from '../hooks/useToast'
import { useConfirm } from '../hooks/useConfirm'
import {
  MESES,
  MESES_ABBR,
  formatFechaLegible,
  formatRangoSemanaPrograma,
  addDaysIso,
  inferirAfectaReunion,
  getHoyLocalIso,
} from '../lib/fechas'
import { formatHora12 } from '../lib/horarios'
import { buildSemanasConParticipaciones } from '../lib/semanasFallback'
import {
  ESTADO_REVISION_META,
  normalizarEstadoRevision,
} from '../lib/conflictosRotacion'
import {
  agruparGridEnSemanas,
  clasificarEventosAgenda,
} from '../lib/semanalResumen'
import Toast from './Toast'
import ConfirmDialog from './ConfirmDialog'
import { SkeletonCalendario } from './Skeleton'
import { Button } from './ui/Button'
import { Badge } from './ui/Badge'
import { Select } from './ui/Select'
import { Sheet } from './ui/Sheet'
import { EmptyState } from './ui/EmptyState'
import { TimePickerModal } from './ui/TimePickerModal'

// eslint-disable-next-line react-refresh/only-export-components
export const TIPOS_EVENTO_DEFAULT = [
  {
    id: 'visita_sc',
    label: 'Visita del Superintendente de Circuito',
    shortLabel: 'Visita SC',
    color: 'emerald',
    dotClass: 'bg-emerald-500',
    desc: 'Discurso de servicio de 30 min sustituye el Estudio Bíblico de Congregación',
  },
  {
    id: 'visita_sucursal',
    label: 'Visita de Representante de Sucursal',
    shortLabel: 'Visita Sucursal',
    color: 'emerald',
    dotClass: 'bg-emerald-500',
    desc: 'Discurso especial de 30 min sustituye el Estudio Bíblico de Congregación',
  },
  {
    id: 'asamblea_circuito',
    label: 'Asamblea de Circuito',
    shortLabel: 'Asamblea de Circuito',
    color: 'purple',
    dotClass: 'bg-purple-500',
    desc: '1 día de asamblea · Cancela la reunión entre semana y la de esa fecha',
  },
  {
    id: 'asamblea_regional',
    label: 'Asamblea Regional',
    shortLabel: 'Asamblea Regional',
    color: 'blue',
    dotClass: 'bg-sky-500',
    desc: '3 días seguidos de asamblea · Cancela la reunión entre semana y las de esos días',
  },
  {
    id: 'conmemoracion',
    label: 'Conmemoración',
    shortLabel: 'Conmemoración',
    color: 'rose',
    dotClass: 'bg-rose-600',
    desc: 'Conmemoración de la muerte de Cristo · Si cae entre semana, no hay reunión ordinaria',
  },
  {
    id: 'reunion_desplazada',
    label: 'Reunión Desplazada',
    shortLabel: 'Reunión Desplazada',
    color: 'amber',
    dotClass: 'bg-amber-500',
    desc: 'Traslada la reunión de su día habitual a una nueva fecha u hora',
  },
  {
    id: 'reunion_cancelada',
    label: 'Reunión Cancelada',
    shortLabel: 'Reunión Cancelada',
    color: 'red',
    dotClass: 'bg-red-500',
    desc: 'Suspende la reunión ordinaria de la fecha seleccionada',
  },
]

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const DIAS_SEMANA_CORTOS_JS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

const DIA_SEMANA_MAP = {
  Lunes: 1,
  Martes: 2,
  Miércoles: 3,
  Jueves: 4,
  Viernes: 5,
  Sábado: 6,
  Domingo: 0,
}

const FILTROS_EVENTO = [
  { id: 'ALL', label: 'Todos', dot: null },
  { id: 'visitas', label: 'Visitas', dot: 'bg-emerald-500' },
  { id: 'asambleas', label: 'Asambleas / Conm.', dot: 'bg-purple-500' },
  { id: 'cambios', label: 'Traslados / Cancel.', dot: 'bg-amber-500' },
]

function matchesFiltroEvento(evt, filtroId) {
  if (!evt || filtroId === 'ALL') return true
  if (filtroId === 'visitas') {
    return evt.tipo_evento === 'visita_sc' || evt.tipo_evento === 'visita_sucursal'
  }
  if (filtroId === 'asambleas') {
    return (
      evt.tipo_evento === 'asamblea_circuito' ||
      evt.tipo_evento === 'asamblea_regional' ||
      evt.tipo_evento === 'conmemoracion'
    )
  }
  if (filtroId === 'cambios') {
    return (
      evt.tipo_evento === 'reunion_desplazada' ||
      evt.tipo_evento === 'reunion_cancelada'
    )
  }
  return true
}

function formatFechaCortaNotion(isoStr) {
  if (!isoStr) return 'Seleccionar fecha'
  const [y, m, d] = String(isoStr).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return isoStr
  const dt = new Date(y, m - 1, d)
  const diaSem = DIAS_SEMANA_CORTOS_JS[dt.getDay()]
  const mesNom = MESES_ABBR[m - 1]
  return `${diaSem}, ${d} ${mesNom} ${y}`
}

function formatDateLocal(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getDiaSemanaNorm(jsDay) {
  return jsDay === 0 ? 6 : jsDay - 1
}

function getMetaTipo(tipoId, tiposEvento = TIPOS_EVENTO_DEFAULT) {
  return (
    tiposEvento.find(t => t.id === tipoId) ||
    TIPOS_EVENTO_DEFAULT.find(t => t.id === tipoId) || {
      label: tipoId,
      shortLabel: tipoId,
      color: 'neutral',
      dotClass: 'bg-zinc-400',
    }
  )
}

function getEventPillStyle(tipoEvento) {
  if (tipoEvento === 'visita_sc' || tipoEvento === 'visita_sucursal') {
    return 'bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-l-[3px] border-l-emerald-500 hover:bg-emerald-500/20'
  }
  if (tipoEvento === 'asamblea_regional') {
    return 'bg-sky-500/14 dark:bg-sky-500/18 text-sky-900 dark:text-sky-200 border-l-[3px] border-l-sky-500 hover:bg-sky-500/25'
  }
  if (tipoEvento === 'conmemoracion') {
    return 'bg-rose-500/14 dark:bg-rose-500/18 text-rose-900 dark:text-rose-200 border-l-[3px] border-l-rose-600 hover:bg-rose-500/22'
  }
  if (tipoEvento === 'reunion_desplazada') {
    return 'bg-amber-500/12 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 border-l-[3px] border-l-amber-500 hover:bg-amber-500/20'
  }
  if (tipoEvento === 'reunion_cancelada') {
    return 'bg-red-500/12 dark:bg-red-500/15 text-red-900 dark:text-red-200 border-l-[3px] border-l-red-500 hover:bg-red-500/20'
  }
  return 'bg-purple-500/12 dark:bg-purple-500/15 text-purple-900 dark:text-purple-200 border-l-[3px] border-l-purple-500 hover:bg-purple-500/20'
}

export function CalendarioEventos({
  eventos: propEventos,
  semanas: propSemanas,
  diaReunionEntreSemana: propDiaEntre,
  diaReunionFinSemana: propDiaFin,
  config: propConfig,
  tiposEvento = TIPOS_EVENTO_DEFAULT,
  standalone = false,
  rol = 'admin',
  readOnly = false,
  onNavigate,
}) {
  const ctxClient = useContext(QueryClientContext)
  const resolvedClient = ctxClient || fallbackQueryClient
  const queriesEnabled = Boolean(ctxClient)

  const { config: hookConfig } = useConfiguracion()
  const {
    eventos: hookEventos,
    loading: loadingEventos,
    saving: savingEventos,
    guardarEvento,
    eliminarEvento,
  } = useEventosReunion()
  const { data: hookSemanas = [], isLoading: loadingSemanas } = useSemanasQuery(
    { enabled: queriesEnabled },
    resolvedClient
  )
  const { data: partes = [] } = usePartesQuery({ enabled: queriesEnabled }, resolvedClient)
  const { data: asignaciones = [] } = useAsignacionesQuery({ enabled: queriesEnabled }, resolvedClient)
  const { data: personas = [] } = usePersonasQuery({ enabled: queriesEnabled }, resolvedClient)
  const { data: participaciones = [] } = useParticipacionesQuery({ enabled: queriesEnabled }, resolvedClient)

  const { toast, success, error: toastError } = useToast()
  const { confirm, confirmProps } = useConfirm()

  const activeConfig = propConfig || hookConfig
  const rawEventos = propEventos ?? hookEventos
  const eventos = useMemo(
    () => (Array.isArray(rawEventos) ? rawEventos.filter(Boolean) : []),
    [rawEventos]
  )
  const semanas = useMemo(
    () =>
      Array.isArray(propSemanas) && propSemanas.length > 0
        ? propSemanas
        : Array.isArray(hookSemanas)
        ? hookSemanas
        : [],
    [propSemanas, hookSemanas]
  )
  const canEdit = !readOnly && rol === 'admin'
  const hoyIso = getHoyLocalIso()

  const diaReunionEntreSemana = propDiaEntre || activeConfig?.diaReunionEntreSemana || 'Martes'
  const diaReunionFinSemana = propDiaFin || activeConfig?.diaReunionFinSemana || 'Sábado'
  const horaEntreLabel = formatHora12(activeConfig?.horaReunionEntreSemana || '19:30')
  const horaFinLabel = formatHora12(activeConfig?.horaReunionFinSemana || '18:00')

  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [vistaModo, setVistaModo] = useState('calendario') // 'calendario' | 'lista'
  const [filtroTipo, setFiltroTipo] = useState('ALL')
  const [mostrarS140, setMostrarS140] = useState(true)
  const [selectedWeekMonday, setSelectedWeekMonday] = useState(null)
  const [selectedDayIso, setSelectedDayIso] = useState(() => hoyIso)
  const [mostrarPasados, setMostrarPasados] = useState(false)

  // Side-sheet crear/editar evento
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingEvento, setEditingEvento] = useState(null)
  const [timePickerOpen, setTimePickerOpen] = useState(false)
  const [programaStatus, setProgramaStatus] = useState('idle') // 'idle' | 'loading' | 'loaded' | 'not_published' | 'error'
  const [programaMsg, setProgramaMsg] = useState('')
  const programaReqIdRef = useRef(0)
  const [eventoForm, setEventoForm] = useState({
    semana_id: '',
    tipo_evento: 'visita_sc',
    titulo_evento: 'Visita del Superintendente de Circuito',
    fecha_original: '',
    fecha_efectiva: '',
    hora_efectiva: '',
    afecta_reunion: 'entre_semana',
    descripcion: '',
    nombre_visitante: '',
    oracion_visitante: true,
    subtipo_evento: '',
    programa_asamblea_id: null,
    datos_programa: null,
    lugar: '',
  })

  const anio = currentDate.getFullYear()
  const mesIndex = currentDate.getMonth()

  const aniosDisponibles = useMemo(() => {
    const currentY = new Date().getFullYear()
    const set = new Set([currentY - 1, currentY, currentY + 1, currentY + 2])
    semanas.forEach(s => {
      const y = s.anio ? Number(s.anio) : Number(String(s.fecha_inicio || '').slice(0, 4))
      if (y) set.add(y)
    })
    eventos.forEach(e => {
      const y = Number(String(e.fecha_efectiva || e.fecha_original || '').slice(0, 4))
      if (y) set.add(y)
    })
    return Array.from(set).sort((a, b) => a - b)
  }, [semanas, eventos])

  const eventosFiltrados = useMemo(
    () => eventos.filter(e => matchesFiltroEvento(e, filtroTipo)),
    [eventos, filtroTipo]
  )

  const semanasUnificadas = useMemo(
    () => buildSemanasConParticipaciones(semanas, participaciones),
    [semanas, participaciones]
  )

  const diasGrid = useMemo(() => {
    const primerDiaMes = new Date(anio, mesIndex, 1)
    const ultimoDiaMes = new Date(anio, mesIndex + 1, 0)
    const totalDiasMes = ultimoDiaMes.getDate()
    const diaSemanaInicio = getDiaSemanaNorm(primerDiaMes.getDay())
    const dias = []

    const ultimoDiaMesAnt = new Date(anio, mesIndex, 0).getDate()
    for (let i = diaSemanaInicio - 1; i >= 0; i--) {
      const d = ultimoDiaMesAnt - i
      const dateObj = new Date(anio, mesIndex - 1, d)
      dias.push({
        numero: d,
        iso: formatDateLocal(dateObj),
        dateObj,
        esMesActual: false,
        esHoy: false,
      })
    }

    for (let d = 1; d <= totalDiasMes; d++) {
      const dateObj = new Date(anio, mesIndex, d)
      const iso = `${anio}-${String(mesIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      dias.push({
        numero: d,
        iso,
        dateObj,
        esMesActual: true,
        esHoy: iso === hoyIso,
      })
    }

    const resto = (7 - (dias.length % 7)) % 7
    for (let d = 1; d <= resto; d++) {
      const dateObj = new Date(anio, mesIndex + 1, d)
      dias.push({
        numero: d,
        iso: formatDateLocal(dateObj),
        dateObj,
        esMesActual: false,
        esHoy: false,
      })
    }

    return dias
  }, [anio, mesIndex, hoyIso])

  const filasSemanales = useMemo(
    () =>
      agruparGridEnSemanas({
        diasGrid,
        semanas,
        semanasUnificadas,
        eventos,
        partes,
        asignaciones,
        historial: [],
        config: activeConfig,
        personas,
        hoyIso,
      }),
    [diasGrid, semanas, semanasUnificadas, eventos, partes, asignaciones, activeConfig, personas, hoyIso]
  )

  const selectedRow = useMemo(() => {
    if (filasSemanales.length === 0) return null
    if (selectedWeekMonday) {
      const match = filasSemanales.find(f => f.mondayIso === selectedWeekMonday)
      if (match) return match
    }
    return (
      filasSemanales.find(f => f.esSemanaActual) ||
      filasSemanales.find(f => f.semanaPrograma) ||
      filasSemanales[0]
    )
  }, [filasSemanales, selectedWeekMonday])

  // Roles clave de la semana seleccionada para vista rápida en el inspector
  const rolesClaveSelected = useMemo(() => {
    const sem = selectedRow?.semanaPrograma
    if (!sem) return null
    const partesSem = partes.filter(p => p.semana_id === sem.id)
    const getNombreRol = tipo => {
      const p = partesSem.find(item => item.tipo_asignacion === tipo)
      if (!p) return null
      const asig = asignaciones.find(a => a.parte_id === p.id && a.rol === 'principal')
      if (!asig?.clave) return null
      return personas.find(per => per.clave === asig.clave)?.nombre || null
    }
    return {
      presidente: getNombreRol('P'),
      tesoros: getNombreRol('TB'),
      ebc: selectedRow.impacto?.esVisita
        ? `${selectedRow.impacto.nombreVisitante} (Visitante)`
        : getNombreRol('EBC_CON'),
    }
  }, [selectedRow, partes, asignaciones, personas])

  const agendaClasificada = useMemo(
    () => clasificarEventosAgenda(eventosFiltrados, hoyIso),
    [eventosFiltrados, hoyIso]
  )

  const proximosResumen = useMemo(
    () => clasificarEventosAgenda(eventos, hoyIso).proximos.slice(0, 5),
    [eventos, hoyIso]
  )

  function findSemanaForIso(iso) {
    if (!iso || !semanas?.length) return null
    return semanas.find(s => iso >= s.fecha_inicio && iso <= s.fecha_fin) || null
  }

  function findSemanaForEvento(evt) {
    if (!evt) return null
    if (evt.semana_id) {
      const byId = semanas.find(s => s.id === evt.semana_id)
      if (byId) return byId
    }
    const baseIso = String(evt.fecha_efectiva || evt.fecha_original || '').slice(0, 10)
    if (!baseIso) return null
    if (evt.tipo_evento === 'asamblea_regional') {
      return (
        findSemanaForIso(baseIso) ||
        findSemanaForIso(addDaysIso(baseIso, 1)) ||
        findSemanaForIso(addDaysIso(baseIso, 2))
      )
    }
    return findSemanaForIso(baseIso)
  }

  function getEventosParaDia(iso, dateObj) {
    if (!dateObj || eventosFiltrados.length === 0) return []
    const numDiaJS = dateObj.getDay()
    const numEntreSemana = DIA_SEMANA_MAP[diaReunionEntreSemana] ?? 2
    const numFinSemana = DIA_SEMANA_MAP[diaReunionFinSemana] ?? 6
    const esDiaReunion = numDiaJS === numEntreSemana || numDiaJS === numFinSemana
    const resultados = []

    for (const evt of eventosFiltrados) {
      if (evt.tipo_evento === 'asamblea_regional') {
        const startIso = evt.fecha_efectiva || evt.fecha_original
        if (startIso) {
          if (iso === startIso) {
            resultados.push({ evt, spanPos: 'start', diaIndice: 1, totalDias: 3 })
          } else if (iso === addDaysIso(startIso, 1)) {
            resultados.push({ evt, spanPos: 'middle', diaIndice: 2, totalDias: 3 })
          } else if (iso === addDaysIso(startIso, 2)) {
            resultados.push({ evt, spanPos: 'end', diaIndice: 3, totalDias: 3 })
          }
          continue
        }
      }

      if (evt.fecha_efectiva === iso) {
        resultados.push({ evt, spanPos: 'single', diaIndice: 1, totalDias: 1 })
        continue
      }
      if (evt.fecha_original === iso && !evt.fecha_efectiva) {
        resultados.push({ evt, spanPos: 'single', diaIndice: 1, totalDias: 1 })
        continue
      }
      if (evt.semana_id && !evt.fecha_efectiva && !evt.fecha_original) {
        const sem = semanas.find(s => s.id === evt.semana_id)
        if (sem && sem.fecha_inicio && sem.fecha_fin) {
          const dentro = iso >= sem.fecha_inicio && iso <= sem.fecha_fin
          if (dentro && (esDiaReunion || iso === sem.fecha_inicio)) {
            resultados.push({ evt, spanPos: 'single', diaIndice: 1, totalDias: 1 })
          }
        }
      }
    }
    return resultados
  }

  function handleSaltarAFecha(isoStr) {
    if (!isoStr) return
    const isoClean = String(isoStr).slice(0, 10)
    const [y, m, d] = isoClean.split('-').map(Number)
    if (!y || !m || !d) return
    const dt = new Date(y, m - 1, d)
    setCurrentDate(new Date(y, m - 1, 1))
    const day = dt.getDay()
    const diffToMon = day === 0 ? -6 : 1 - day
    setSelectedWeekMonday(addDaysIso(isoClean, diffToMon))
    setSelectedDayIso(isoClean)
    setVistaModo('calendario')
  }

  async function buscarProgramaAsambleaEvento(tipo, subtipo, fechaIso, force = false) {
    if (tipo === 'asamblea_circuito' && !subtipo) return
    if (tipo !== 'asamblea_circuito' && tipo !== 'asamblea_regional') return

    const reqId = ++programaReqIdRef.current
    setProgramaStatus('loading')
    setProgramaMsg('')

    const res = await cargarProgramaAsamblea({
      tipo,
      subtipo: tipo === 'asamblea_regional' ? null : subtipo,
      fecha: fechaIso,
      force,
      supabaseClient: supabase,
    })

    // Evitar condiciones de carrera si el usuario cambió tipo, modalidad o fecha mientras cargaba
    if (reqId !== programaReqIdRef.current) return

    const esRegional = tipo === 'asamblea_regional'
    const prefijoAuto = esRegional ? 'Asamblea Regional:' : 'Asamblea de Circuito:'
    const labelBase = esRegional ? 'Asamblea Regional' : 'Asamblea de Circuito'
    const horaDefault = esRegional ? '09:20' : '09:40'

    if (res.programa) {
      const snapshot = normalizarSnapshotPrograma(res.programa)
      setProgramaStatus('loaded')
      setProgramaMsg('')
      setEventoForm(prev => {
        if (prev.tipo_evento !== tipo) return prev
        const esTituloAuto =
          !prev.titulo_evento ||
          prev.titulo_evento === labelBase ||
          prev.titulo_evento.startsWith('Asamblea de Circuito:') ||
          prev.titulo_evento.startsWith('Asamblea Regional:') ||
          (prev.datos_programa?.tema &&
            prev.titulo_evento === `${prefijoAuto} ${prev.datos_programa.tema}`)
        const nuevoTitulo =
          esTituloAuto && snapshot?.tema
            ? `${prefijoAuto} ${snapshot.tema}`
            : prev.titulo_evento

        const esHoraAuto =
          !prev.hora_efectiva ||
          prev.hora_efectiva === '09:40' ||
          prev.hora_efectiva === '09:20' ||
          (prev.datos_programa?.hora_inicio &&
            prev.hora_efectiva === prev.datos_programa.hora_inicio)
        const nuevaHora =
          esHoraAuto && snapshot?.hora_inicio
            ? snapshot.hora_inicio
            : prev.hora_efectiva || horaDefault

        return {
          ...prev,
          titulo_evento: nuevoTitulo,
          hora_efectiva: nuevaHora,
          programa_asamblea_id: res.programa.id || null,
          datos_programa: snapshot,
        }
      })
    } else if (res.status === 'not_published') {
      setProgramaStatus('not_published')
      setProgramaMsg(
        res.message ||
          `El programa oficial de ${labelBase.toLowerCase()} para este periodo aún no está publicado en JW.org.`
      )
      setEventoForm(prev => ({
        ...prev,
        programa_asamblea_id: null,
        datos_programa: null,
        hora_efectiva: prev.hora_efectiva || horaDefault,
      }))
    } else {
      setProgramaStatus('error')
      setProgramaMsg(res.error || 'No se pudo consultar el programa oficial en JW.org.')
    }
  }

  function handleOpenCrear(initData = {}) {
    if (!canEdit) return
    const fechaClick = initData.fecha_efectiva || initData.fecha_original || hoyIso
    const semMatch = initData.semana_id
      ? semanas.find(s => s.id === initData.semana_id)
      : findSemanaForIso(fechaClick)

    const [y, m, d] = fechaClick.split('-').map(Number)
    const dayOfWeek = new Date(y, m - 1, d).getDay()
    const numFin = DIA_SEMANA_MAP[diaReunionFinSemana] ?? 6
    const tipoDefault =
      initData.tipo_evento ||
      (dayOfWeek === 5
        ? 'asamblea_regional'
        : dayOfWeek === numFin
        ? 'asamblea_circuito'
        : 'visita_sc')
    const opt = tiposEvento.find(t => t.id === tipoDefault) || tiposEvento[0]
    const afectaAuto = inferirAfectaReunion(
      tipoDefault,
      fechaClick,
      diaReunionEntreSemana,
      diaReunionFinSemana
    )

    programaReqIdRef.current++
    setProgramaStatus('idle')
    setProgramaMsg('')
    setEditingEvento(null)
    setEventoForm({
      semana_id: semMatch?.id || '',
      tipo_evento: tipoDefault,
      titulo_evento:
        tipoDefault === 'conmemoracion'
          ? 'Conmemoración de la muerte de Cristo'
          : opt?.label || 'Visita del Superintendente de Circuito',
      fecha_original: fechaClick,
      fecha_efectiva:
        tipoDefault === 'reunion_desplazada' ? addDaysIso(fechaClick, 1) : fechaClick,
      hora_efectiva:
        tipoDefault === 'asamblea_circuito'
          ? '09:40'
          : tipoDefault === 'asamblea_regional'
          ? '09:20'
          : tipoDefault === 'conmemoracion'
          ? '19:00'
          : '',
      afecta_reunion: afectaAuto,
      descripcion: '',
      nombre_visitante:
        tipoDefault === 'visita_sc'
          ? activeConfig?.nombreSuperintendenteCircuito || ''
          : '',
      oracion_visitante: true,
      subtipo_evento: '',
      programa_asamblea_id: null,
      datos_programa: null,
      lugar:
        tipoDefault === 'conmemoracion' ? activeConfig?.direccionSalon || '' : '',
    })
    setSheetOpen(true)

    if (tipoDefault === 'asamblea_regional' && fechaClick) {
      buscarProgramaAsambleaEvento('asamblea_regional', null, fechaClick, false)
    }
  }

  function handleOpenEditar(evt) {
    if (!evt) return
    const baseFecha = evt.fecha_original || evt.fecha_efectiva || ''
    const afectaAuto = inferirAfectaReunion(
      evt.tipo_evento,
      baseFecha,
      diaReunionEntreSemana,
      diaReunionFinSemana
    )
    const subtipoInit =
      evt.tipo_evento === 'asamblea_circuito'
        ? evt.subtipo_evento || evt.datos_programa?.subtipo || ''
        : ''
    programaReqIdRef.current++
    setProgramaStatus(evt.datos_programa ? 'loaded' : 'idle')
    setProgramaMsg('')
    setEditingEvento(evt)
    setEventoForm({
      semana_id: evt.semana_id || findSemanaForIso(baseFecha)?.id || '',
      tipo_evento: evt.tipo_evento || 'visita_sc',
      titulo_evento: evt.titulo_evento || '',
      fecha_original: evt.fecha_original || evt.fecha_efectiva || '',
      fecha_efectiva: evt.fecha_efectiva || evt.fecha_original || '',
      hora_efectiva: evt.hora_efectiva || evt.datos_programa?.hora_inicio || '',
      afecta_reunion: evt.afecta_reunion || afectaAuto,
      descripcion: evt.descripcion
        ? evt.descripcion.replace(/\[VISITANTE:[^\]]+\]/, '').trim()
        : '',
      nombre_visitante: evt.nombre_visitante || '',
      oracion_visitante: evt.oracion_visitante !== false,
      subtipo_evento: subtipoInit,
      programa_asamblea_id: evt.programa_asamblea_id || null,
      datos_programa: evt.datos_programa || null,
      lugar: evt.lugar || '',
    })
    setSheetOpen(true)
  }

  async function handleSaveInternal(e) {
    e?.preventDefault?.()
    if (!canEdit) return

    if (!eventoForm.titulo_evento.trim()) {
      toastError('Indica un título para el evento.')
      return
    }
    if (
      eventoForm.tipo_evento === 'asamblea_circuito' &&
      !eventoForm.subtipo_evento
    ) {
      toastError(
        'Indica si la Asamblea de Circuito será con el Superintendente de Circuito o con Representante de la Sucursal.'
      )
      return
    }
    if (
      (eventoForm.tipo_evento === 'visita_sc' ||
        eventoForm.tipo_evento === 'visita_sucursal') &&
      !eventoForm.nombre_visitante?.trim()
    ) {
      toastError('Indica el nombre del orador visitante.')
      return
    }

    const fechaBase =
      eventoForm.tipo_evento === 'reunion_desplazada'
        ? eventoForm.fecha_original || eventoForm.fecha_efectiva
        : eventoForm.fecha_efectiva || eventoForm.fecha_original

    const afectaCalculada = inferirAfectaReunion(
      eventoForm.tipo_evento,
      fechaBase,
      diaReunionEntreSemana,
      diaReunionFinSemana
    )

    const semMatch =
      findSemanaForIso(fechaBase) ||
      (eventoForm.tipo_evento === 'asamblea_regional'
        ? findSemanaForIso(addDaysIso(fechaBase, 1)) ||
          findSemanaForIso(addDaysIso(fechaBase, 2))
        : null)

    const esAC = eventoForm.tipo_evento === 'asamblea_circuito'
    const esAR = eventoForm.tipo_evento === 'asamblea_regional'
    const esAsambleaTipo = esAC || esAR
    const admiteLugar = esAsambleaTipo || eventoForm.tipo_evento === 'conmemoracion'
    const payload = {
      ...eventoForm,
      id: editingEvento?.id,
      fecha_original: fechaBase,
      fecha_efectiva:
        eventoForm.tipo_evento === 'reunion_desplazada'
          ? eventoForm.fecha_efectiva
          : fechaBase,
      afecta_reunion: afectaCalculada,
      semana_id: semMatch?.id || eventoForm.semana_id || null,
      subtipo_evento: esAC ? eventoForm.subtipo_evento || null : null,
      programa_asamblea_id: esAsambleaTipo ? eventoForm.programa_asamblea_id || null : null,
      datos_programa: esAsambleaTipo ? eventoForm.datos_programa || null : null,
      lugar: admiteLugar ? eventoForm.lugar?.trim() || null : null,
    }

    const res = await guardarEvento(payload)
    if (res.ok) {
      success(editingEvento ? 'Evento actualizado.' : 'Evento agendado.')
      setSheetOpen(false)
    } else {
      toastError('Error al guardar: ' + (res.error?.message || 'Error desconocido'))
    }
  }

  async function handleDeleteInternal(id, titulo) {
    if (!canEdit) return
    const ok = await confirm({
      title: '¿Eliminar evento?',
      message: `Se eliminará "${titulo}" del calendario y dejará de afectar el programa S-140.`,
      confirmText: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    const res = await eliminarEvento(id)
    if (res.ok) {
      success('Evento eliminado.')
      setSheetOpen(false)
    } else {
      toastError('No se pudo eliminar: ' + res.error?.message)
    }
  }

  const fechaBaseForm =
    eventoForm.tipo_evento === 'reunion_desplazada'
      ? eventoForm.fecha_original || eventoForm.fecha_efectiva
      : eventoForm.fecha_efectiva || eventoForm.fecha_original

  const afectaAutoActual = inferirAfectaReunion(
    eventoForm.tipo_evento,
    fechaBaseForm,
    diaReunionEntreSemana,
    diaReunionFinSemana
  )

  const textoImpactoReunion = useMemo(() => {
    const diaEntreStr = String(diaReunionEntreSemana || 'martes').toLowerCase()
    const diaFinStr = String(diaReunionFinSemana || 'sábado').toLowerCase()
    const etiquetaReunion =
      afectaAutoActual === 'ambas'
        ? `ambas reuniones (${diaReunionEntreSemana} y ${diaReunionFinSemana})`
        : afectaAutoActual === 'fin_semana'
        ? `la reunión del ${diaFinStr}`
        : `la reunión del ${diaEntreStr}`

    const etiquetaAsamblea =
      afectaAutoActual === 'entre_semana'
        ? `la reunión entre semana (${diaEntreStr})`
        : `la reunión entre semana (${diaEntreStr}) y la del ${diaFinStr}`

    if (eventoForm.tipo_evento === 'asamblea_regional') {
      return `3 días seguidos · Cancela automáticamente ${etiquetaAsamblea}`
    }
    if (eventoForm.tipo_evento === 'asamblea_circuito') {
      return `Cancela automáticamente ${etiquetaAsamblea}`
    }
    if (eventoForm.tipo_evento === 'conmemoracion') {
      return afectaAutoActual === 'fin_semana'
        ? `Evento especial en fin de semana · La reunión del ${diaEntreStr} se celebra normalmente`
        : `Evento especial entre semana · Cancela automáticamente la reunión del ${diaEntreStr}`
    }
    if (eventoForm.tipo_evento === 'reunion_cancelada') {
      return `Cancela automáticamente ${etiquetaReunion}`
    }
    if (eventoForm.tipo_evento === 'reunion_desplazada') {
      return `Traslada ${etiquetaReunion} a la nueva fecha indicada`
    }
    if (
      eventoForm.tipo_evento === 'visita_sc' ||
      eventoForm.tipo_evento === 'visita_sucursal'
    ) {
      return 'Adapta el S-140 de la semana (Discurso de 30 min y omite EBC)'
    }
    return `Afecta ${etiquetaReunion}`
  }, [
    eventoForm.tipo_evento,
    afectaAutoActual,
    diaReunionEntreSemana,
    diaReunionFinSemana,
  ])

  const metaTipoSeleccionado = getMetaTipo(eventoForm.tipo_evento, tiposEvento)

  const selectedDayInfo = (() => {
    if (!selectedDayIso) return null
    const isoClean = String(selectedDayIso).slice(0, 10)
    const [y, m, d] = isoClean.split('-').map(Number)
    if (!y || !m || !d) return null
    const dateObj = new Date(y, m - 1, d)
    const numDiaJS = dateObj.getDay()
    const numEntre = DIA_SEMANA_MAP[diaReunionEntreSemana] ?? 2
    const numFin = DIA_SEMANA_MAP[diaReunionFinSemana] ?? 6
    const esDiaReunion = numDiaJS === numEntre || numDiaJS === numFin
    const horaReunion =
      numDiaJS === numEntre ? horaEntreLabel : numDiaJS === numFin ? horaFinLabel : null
    const evts = getEventosParaDia(isoClean, dateObj)
    const filaSemanaDia = filasSemanales.find(
      r => isoClean >= r.mondayIso && isoClean <= r.sundayIso
    )
    const reunionSuspendida =
      esDiaReunion &&
      (evts.some(({ evt }) =>
        ['asamblea_regional', 'asamblea_circuito', 'conmemoracion', 'reunion_cancelada'].includes(
          evt.tipo_evento
        )
      ) ||
        (numDiaJS === numEntre && Boolean(filaSemanaDia?.impacto?.cancelaEntreSemana)))
    return {
      iso: isoClean,
      fechaLegible: formatFechaLegible(isoClean, true),
      esHoy: isoClean === hoyIso,
      esDiaReunion,
      horaReunion,
      reunionSuspendida,
      eventos: evts,
      semana: findSemanaForIso(isoClean),
    }
  })()

  const renderBadgeSemana = row => {
    if (!row.semanaPrograma) {
      if (row.semanaFallback) {
        return (
          <Badge variant="info" size="xs">
            Registros
          </Badge>
        )
      }
      return (
        <span className="text-[10px] font-mono text-text3">Sin EPUB</span>
      )
    }

    const est = row.estado
    if (est?.esCancelada) {
      return (
        <Badge variant={row.impacto?.esConmemoracion ? 'danger' : 'purple'} size="xs">
          {row.impacto?.esConmemoracion
            ? 'Conmemoración'
            : row.impacto?.esAsamblea
            ? 'Asamblea'
            : 'Cancelada'}
        </Badge>
      )
    }
    if (est?.estadoRevision === 'verificada') {
      return (
        <Badge variant="success" size="xs" dot>
          Verificada
        </Badge>
      )
    }
    if (!est || est.totalPartes === 0) {
      return (
        <Badge variant="neutral" size="xs">
          Sin partes
        </Badge>
      )
    }
    const variant =
      est.asignadas === est.totalPartes
        ? 'success'
        : est.asignadas > 0
        ? 'warning'
        : 'neutral'
    return (
      <Badge variant={variant} size="xs" dot={est.asignadas > 0}>
        {est.asignadas}/{est.totalPartes}
      </Badge>
    )
  }

  const isInitialLoading =
    propEventos == null &&
    propSemanas == null &&
    (loadingEventos || (queriesEnabled && loadingSemanas))

  if (isInitialLoading) {
    return <SkeletonCalendario standalone={standalone} />
  }

  return (
    <div className={standalone ? 'space-y-5 max-w-7xl mx-auto pb-14' : 'space-y-4'}>
      <Toast toast={toast} />
      <ConfirmDialog {...confirmProps} />

      {/* ── CABECERA (solo cuando se abre desde la Sidebar como vista principal) ── */}
      {standalone && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl font-medium tracking-tight text-text1">
                Calendario de la Congregación
              </h1>
              {canEdit ? (
                <Badge variant="success" size="sm">
                  <ShieldCheck className="w-3 h-3" />
                  Modo administrador
                </Badge>
              ) : (
                <Badge variant="neutral" size="sm">
                  <Eye className="w-3 h-3" />
                  Solo lectura
                </Badge>
              )}
            </div>
            <p className="text-xs text-text2 mt-1">
              Haz clic en el carril de una semana para abrirla directo en Programa S-140, o selecciona un día para inspeccionar detalles y eventos.
            </p>
          </div>
        </div>
      )}

      {/* ── BARRA DE NAVEGACIÓN, FILTROS Y TOGGLE DE VISTA ── */}
      <div className="rounded-2xl bg-surface border border-border shadow-2xs overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-border/80">
          {/* Izquierda: Selector directo Mes/Año + ‹ Hoy › */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-36 shrink-0">
              <Select
                size="sm"
                aria-label="Seleccionar mes"
                value={String(mesIndex)}
                onChange={e =>
                  setCurrentDate(new Date(anio, Number(e.target.value), 1))
                }
              >
                {MESES.map((m, idx) => (
                  <option key={m} value={String(idx)}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-24 shrink-0">
              <Select
                size="sm"
                aria-label="Seleccionar año"
                value={String(anio)}
                onChange={e =>
                  setCurrentDate(new Date(Number(e.target.value), mesIndex, 1))
                }
              >
                {aniosDisponibles.map(y => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(anio, mesIndex - 1, 1))}
                className="p-1.5 rounded-lg hover:bg-surface-alt text-text2 hover:text-text1 transition-colors cursor-pointer"
                title="Mes anterior"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const ahora = new Date()
                  setCurrentDate(ahora)
                  setSelectedWeekMonday(null)
                  setSelectedDayIso(hoyIso)
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-lg hover:bg-surface-alt text-text2 hover:text-text1 transition-colors cursor-pointer"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(anio, mesIndex + 1, 1))}
                className="p-1.5 rounded-lg hover:bg-surface-alt text-text2 hover:text-text1 transition-colors cursor-pointer"
                title="Mes siguiente"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Derecha: Toggle Mes / Agenda + Nuevo evento */}
          <div className="flex items-center gap-2.5 justify-between lg:justify-end">
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-surface-alt">
              <button
                type="button"
                onClick={() => setVistaModo('calendario')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  vistaModo === 'calendario'
                    ? 'bg-surface text-text1 shadow-2xs'
                    : 'text-text3 hover:text-text1'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                <span>Mes</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('lista')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  vistaModo === 'lista'
                    ? 'bg-surface text-text1 shadow-2xs'
                    : 'text-text3 hover:text-text1'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Agenda ({eventosFiltrados.length})</span>
              </button>
            </div>

            {canEdit && (
              <Button
                variant="accent"
                size="sm"
                icon={Plus}
                onClick={() =>
                  handleOpenCrear({
                    fecha_efectiva: selectedRow?.mondayIso || hoyIso,
                    semana_id: selectedRow?.semanaPrograma?.id || '',
                  })
                }
              >
                Nuevo evento
              </Button>
            )}
          </div>
        </div>

        {/* Sub-barra de filtros interactivos + Toggle S-140 */}
        <div className="px-4 py-2.5 sm:px-5 bg-surface-alt/40 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {FILTROS_EVENTO.map(f => {
              const active = filtroTipo === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroTipo(f.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                      : 'bg-surface text-text2 border-border hover:text-text1'
                  }`}
                >
                  {f.dot && <span className={`w-1.5 h-1.5 rounded-full ${f.dot}`} />}
                  <span>{f.label}</span>
                </button>
              )
            })}
          </div>

          {vistaModo === 'calendario' && (
            <label className="inline-flex items-center gap-2 text-[11px] text-text2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mostrarS140}
                onChange={e => setMostrarS140(e.target.checked)}
                className="rounded text-accent focus:ring-accent cursor-pointer"
              />
              <span>Mostrar avance S-140 por semana</span>
            </label>
          )}
        </div>

        {/* ── MODO 1: CUADRÍCULA SEMANAL + INSPECTOR LATERAL ── */}
        {vistaModo === 'calendario' ? (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]">
            {/* Columna principal: Cuadrícula por semanas */}
            <div className="min-w-0 xl:border-r border-border">
              {/* Cabecera */}
              <div className="grid grid-cols-7 sm:grid-cols-[112px_repeat(7,minmax(0,1fr))] border-b border-border/80 bg-surface-alt/60 text-[11px] font-medium text-text3">
                <div className="hidden sm:flex items-center px-2.5 py-2 border-r border-border/60 font-mono text-[10px] uppercase tracking-wider">
                  Semana
                </div>
                {DIAS_SEMANA.map((dia, idx) => (
                  <div
                    key={dia}
                    className={`py-2 px-2 text-right border-r border-border/60 last:border-r-0 ${
                      idx >= 5 ? 'text-text3/70' : ''
                    }`}
                  >
                    {dia}
                  </div>
                ))}
              </div>

              {/* Filas semanales */}
              <div>
                {filasSemanales.map(row => {
                  const isRowSelected = selectedRow?.mondayIso === row.mondayIso
                  const clickSemanaDisabled = !row.semanaPrograma

                  return (
                    <div
                      key={row.id}
                      className={`border-b border-border/70 last:border-b-0 transition-colors ${
                        isRowSelected ? 'bg-accent-muted-bg/10' : ''
                      }`}
                    >
                      {/* Franja compacta móvil (<sm) para saltar a Programa S-140 */}
                      <div className="sm:hidden flex items-center justify-between gap-2 px-2.5 py-1.5 bg-surface-alt/45 border-b border-border/50">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWeekMonday(row.mondayIso)
                            setSelectedDayIso(row.mondayIso)
                          }}
                          className="text-[11px] font-medium text-text2 flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{row.rangoCorto}</span>
                          {row.esSemanaActual && (
                            <span className="text-[9px] font-mono uppercase px-1 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                              Hoy
                            </span>
                          )}
                        </button>
                        <div className="flex items-center gap-2">
                          {mostrarS140 && renderBadgeSemana(row)}
                          {row.semanaPrograma && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate?.('programa', {
                                  semanaId: row.semanaPrograma.id,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-accent hover:underline cursor-pointer"
                            >
                              <span>S-140</span>
                              <ArrowRight className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-7 sm:grid-cols-[112px_repeat(7,minmax(0,1fr))] auto-rows-fr">
                        {/* Carril izquierdo de Semana (sm+) — Clic directo a Programa S-140 */}
                        <button
                          type="button"
                          onClick={() => {
                            if (row.semanaPrograma) {
                              onNavigate?.('programa', {
                                semanaId: row.semanaPrograma.id,
                              })
                            } else {
                              setSelectedWeekMonday(row.mondayIso)
                              setSelectedDayIso(row.mondayIso)
                            }
                          }}
                          title={
                            row.semanaPrograma
                              ? `Abrir semana ${row.rangoCorto} en Programa S-140`
                              : 'Seleccionar semana (sin guía EPUB importada)'
                          }
                          className={`hidden sm:flex flex-col justify-between p-2 text-left border-r border-border/70 transition-colors cursor-pointer group/week ${
                            isRowSelected
                              ? 'bg-accent-muted-bg/45'
                              : 'bg-surface-alt/35 hover:bg-surface-alt/80'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold text-text1 leading-tight">
                                {row.rangoCorto}
                              </span>
                            </div>
                            {row.esSemanaActual && (
                              <span className="inline-block text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                                Actual
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5 mt-2">
                            {mostrarS140 && <div>{renderBadgeSemana(row)}</div>}
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium transition-opacity ${
                                clickSemanaDisabled
                                  ? 'text-text3 opacity-70'
                                  : 'text-accent opacity-80 group-hover/week:opacity-100'
                              }`}
                            >
                              <span>{row.semanaPrograma ? 'Programa' : 'Detalles'}</span>
                              <ArrowRight className="w-2.5 h-2.5" />
                            </span>
                          </div>
                        </button>

                        {/* 7 Celdas de día */}
                        {row.dias.map((dia, dIdx) => {
                          const evtsDia = getEventosParaDia(dia.iso, dia.dateObj)
                          const numDiaJS = dia.dateObj.getDay()
                          const numEntre = DIA_SEMANA_MAP[diaReunionEntreSemana] ?? 2
                          const numFin = DIA_SEMANA_MAP[diaReunionFinSemana] ?? 6
                          const esDiaReunion = numDiaJS === numEntre || numDiaJS === numFin
                          const esFinCol = dIdx >= 5
                          const reunionSuspendida =
                            esDiaReunion &&
                            (evtsDia.some(({ evt }) =>
                              [
                                'asamblea_regional',
                                'asamblea_circuito',
                                'reunion_cancelada',
                              ].includes(evt.tipo_evento)
                            ) ||
                              (numDiaJS === numEntre &&
                                Boolean(row.impacto?.cancelaEntreSemana)))

                          const isDiaSelected = selectedDayIso === dia.iso

                          return (
                            <div
                              key={`${dia.iso}-${dIdx}`}
                              onClick={() => {
                                setSelectedWeekMonday(row.mondayIso)
                                setSelectedDayIso(dia.iso)
                              }}
                              onDoubleClick={() => {
                                if (!canEdit) return
                                const sem = findSemanaForIso(dia.iso)
                                handleOpenCrear({
                                  fecha_efectiva: dia.iso,
                                  semana_id: sem?.id || '',
                                })
                              }}
                              className={`min-h-[88px] sm:min-h-[104px] p-1.5 flex flex-col justify-between border-r border-border/70 last:border-r-0 transition-colors cursor-pointer group ${
                                isDiaSelected
                                  ? 'bg-accent-muted-bg/35 ring-2 ring-inset ring-accent/70'
                                  : !dia.esMesActual
                                  ? 'bg-surface-alt/45 hover:bg-surface-alt/65'
                                  : esFinCol
                                  ? 'bg-surface-alt/20 hover:bg-surface-alt/60'
                                  : 'bg-transparent hover:bg-surface-alt/55'
                              }`}
                            >
                              {/* Cabecera de celda */}
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span
                                  className={`text-xs font-mono leading-none rounded-md w-6 h-6 flex items-center justify-center ${
                                    dia.esHoy
                                      ? 'bg-sky-500 text-white font-semibold'
                                      : isDiaSelected
                                      ? 'bg-accent/15 text-accent font-semibold'
                                      : dia.esMesActual
                                      ? 'text-text2 font-medium group-hover:text-text1'
                                      : 'text-zinc-300 dark:text-zinc-700'
                                  }`}
                                >
                                  {dia.numero}
                                </span>

                                {esDiaReunion && dia.esMesActual && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded text-text3 ${
                                      reunionSuspendida
                                        ? 'line-through opacity-45'
                                        : 'bg-zinc-100/85 dark:bg-zinc-800/75'
                                    }`}
                                    title={
                                      reunionSuspendida
                                        ? 'Reunión ordinaria suspendida por evento'
                                        : `Reunión ordinaria (${
                                            numDiaJS === numEntre ? horaEntreLabel : horaFinLabel
                                          })`
                                    }
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        numDiaJS === numEntre
                                          ? 'bg-emerald-500/80'
                                          : 'bg-indigo-400/80'
                                      }`}
                                    />
                                    <span className="hidden md:inline font-mono">
                                      {numDiaJS === numEntre ? horaEntreLabel : horaFinLabel}
                                    </span>
                                  </span>
                                )}
                              </div>

                              {/* Eventos del día */}
                              <div className="space-y-1 my-0.5 flex-1 overflow-hidden">
                                {evtsDia.map(({ evt, spanPos, diaIndice, totalDias }) => {
                                  const meta = getMetaTipo(evt.tipo_evento)
                                  const nombreVis = evt.nombre_visitante
                                  const radiusClass =
                                    spanPos === 'start'
                                      ? 'rounded-l-md rounded-r-xs'
                                      : spanPos === 'middle'
                                      ? 'rounded-xs border-l-0'
                                      : spanPos === 'end'
                                      ? 'rounded-l-xs rounded-r-md border-l-0'
                                      : 'rounded-md'

                                  return (
                                    <div
                                      key={`${evt.id}-${diaIndice}`}
                                      onClick={e => {
                                        e.stopPropagation()
                                        handleOpenEditar(evt)
                                      }}
                                      className={`text-[10.5px] leading-tight px-1.5 py-1 font-medium truncate flex items-center justify-between gap-1 cursor-pointer transition-colors ${getEventPillStyle(
                                        evt.tipo_evento
                                      )} ${radiusClass}`}
                                      title={`${evt.titulo_evento}${
                                        nombreVis ? ` — ${nombreVis}` : ''
                                      }`}
                                    >
                                      <span className="truncate">
                                        {nombreVis
                                          ? `${meta.shortLabel || meta.label}: ${nombreVis}`
                                          : evt.titulo_evento}
                                      </span>
                                      {totalDias > 1 && (
                                        <span className="text-[9px] font-mono opacity-75 shrink-0">
                                          {diaIndice}/{totalDias}
                                        </span>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>

                              {/* Botón discreto + en hover (admins) */}
                              {canEdit ? (
                                <div className="opacity-0 group-hover:opacity-100 transition-opacity flex justify-end pt-0.5">
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation()
                                      const sem = findSemanaForIso(dia.iso)
                                      handleOpenCrear({
                                        fecha_efectiva: dia.iso,
                                        semana_id: sem?.id || '',
                                      })
                                    }}
                                    className="text-[10px] text-text3 hover:text-text1 flex items-center gap-0.5 cursor-pointer py-0.5 px-1 rounded hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
                                    title="Agendar evento en este día"
                                  >
                                    <Plus className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="h-3" />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* ── PANEL INSPECTOR LATERAL DERECHO ── */}
            <aside className="p-4 sm:p-5 bg-surface-alt/25 space-y-5 flex flex-col justify-start border-t xl:border-t-0 border-border">
              {/* Tarjeta 0: Día seleccionado */}
              {selectedDayInfo && (
                <div className="space-y-2.5 pb-4 border-b border-border/80">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-text3">
                        Día seleccionado
                      </span>
                      <h3 className="font-display text-sm font-medium text-text1 leading-snug mt-0.5 capitalize">
                        {selectedDayInfo.fechaLegible}
                      </h3>
                    </div>
                    {selectedDayInfo.esHoy && (
                      <Badge variant="info" size="xs">
                        Hoy
                      </Badge>
                    )}
                  </div>

                  {selectedDayInfo.esDiaReunion && (
                    <div
                      className={`text-[11px] flex items-center gap-1.5 ${
                        selectedDayInfo.reunionSuspendida
                          ? 'text-red-600 dark:text-red-400 line-through'
                          : 'text-text2'
                      }`}
                    >
                      <Clock className="w-3 h-3 shrink-0 text-text3" />
                      <span>
                        {selectedDayInfo.reunionSuspendida
                          ? 'Reunión ordinaria suspendida'
                          : `Reunión ordinaria · ${selectedDayInfo.horaReunion}`}
                      </span>
                    </div>
                  )}

                  {selectedDayInfo.eventos.length > 0 ? (
                    <div className="space-y-1.5">
                      {selectedDayInfo.eventos.map(({ evt, diaIndice, totalDias }) => {
                        const meta = getMetaTipo(evt.tipo_evento)
                        return (
                          <button
                            key={`${evt.id}-${diaIndice}`}
                            type="button"
                            onClick={() => handleOpenEditar(evt)}
                            className="w-full text-left p-2.5 rounded-xl bg-surface hover:bg-surface-alt border border-border hover:border-accent/40 transition-colors cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text2 truncate">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
                                />
                                <span className="truncate">{evt.titulo_evento}</span>
                              </span>
                              {totalDias > 1 && (
                                <span className="text-[10px] font-mono text-text3 shrink-0">
                                  {diaIndice}/{totalDias}
                                </span>
                              )}
                            </div>
                            {evt.nombre_visitante && (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pl-3.5 truncate">
                                {evt.nombre_visitante}
                              </p>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-text3">
                      Sin eventos programados para este día.
                    </p>
                  )}

                  {canEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={Plus}
                      className="w-full"
                      onClick={() =>
                        handleOpenCrear({
                          fecha_efectiva: selectedDayInfo.iso,
                          semana_id: selectedDayInfo.semana?.id || '',
                        })
                      }
                    >
                      Agendar evento este día
                    </Button>
                  )}
                </div>
              )}

              {/* Tarjeta 1: Semana seleccionada */}
              {selectedRow && (
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-text3">
                        Semana seleccionada
                      </span>
                      <h3 className="font-display text-base font-medium text-text1 leading-snug mt-0.5">
                        {formatRangoSemanaPrograma(
                          selectedRow.mondayIso,
                          selectedRow.sundayIso
                        )}
                      </h3>
                    </div>
                    {selectedRow.esSemanaActual && (
                      <Badge variant="info" size="xs">
                        Actual
                      </Badge>
                    )}
                  </div>

                  {selectedRow.semanaPrograma ? (
                    <div className="p-3.5 rounded-xl bg-surface border border-border space-y-3">
                      <div className="flex items-center gap-1.5 text-xs text-text2 font-mono">
                        <BookOpen className="w-3.5 h-3.5 text-text3 shrink-0" />
                        <span className="truncate">
                          {selectedRow.semanaPrograma.capitulo_biblico || 'Lectura semanal'}
                        </span>
                      </div>

                      {selectedRow.estado && !selectedRow.estado.esCancelada && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-text2">
                              <strong className="font-mono text-text1">
                                {selectedRow.estado.asignadas}
                              </strong>
                              /{selectedRow.estado.totalPartes} asignadas
                            </span>
                            <Badge
                              variant={
                                ESTADO_REVISION_META[
                                  normalizarEstadoRevision(
                                    selectedRow.semanaPrograma.estado_revision
                                  )
                                ]?.badgeVariant || 'neutral'
                              }
                              size="xs"
                            >
                              {
                                ESTADO_REVISION_META[
                                  normalizarEstadoRevision(
                                    selectedRow.semanaPrograma.estado_revision
                                  )
                                ]?.label
                              }
                            </Badge>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-border overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                selectedRow.estado.esCompleta
                                  ? 'bg-emerald-500'
                                  : 'bg-amber-500'
                              }`}
                              style={{
                                width: `${selectedRow.estado.pct || 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {rolesClaveSelected && (
                        <div className="pt-1 border-t border-border/70 space-y-1 text-[11px]">
                          {rolesClaveSelected.presidente && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-text3">Presidente</span>
                              <span className="font-medium text-text1 truncate">
                                {rolesClaveSelected.presidente}
                              </span>
                            </div>
                          )}
                          {rolesClaveSelected.tesoros && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-text3">Tesoros</span>
                              <span className="font-medium text-text1 truncate">
                                {rolesClaveSelected.tesoros}
                              </span>
                            </div>
                          )}
                          {rolesClaveSelected.ebc && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-text3">
                                {selectedRow.impacto?.esVisita ? 'Visitante' : 'Conductor EBC'}
                              </span>
                              <span className="font-medium text-text1 truncate">
                                {rolesClaveSelected.ebc}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-surface border border-dashed border-border text-xs text-text2">
                      {selectedRow.semanaFallback
                        ? 'Esta semana cuenta con registros históricos en Participaciones, pero aún no tiene una guía EPUB cargada.'
                        : 'Aún no hay una guía EPUB importada para esta semana.'}
                    </div>
                  )}

                  {selectedRow.evento && (
                    <div
                      onClick={() => handleOpenEditar(selectedRow.evento)}
                      className="p-3 rounded-xl bg-surface border border-border hover:border-accent/40 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              getMetaTipo(selectedRow.evento.tipo_evento).dotClass
                            }`}
                          />
                          {getMetaTipo(selectedRow.evento.tipo_evento).shortLabel}
                        </span>
                        <span className="text-[10px] text-accent font-medium">
                          {canEdit ? 'Editar' : 'Ver'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-text1">
                        {selectedRow.evento.titulo_evento}
                      </p>
                      {selectedRow.evento.nombre_visitante && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          {selectedRow.evento.nombre_visitante}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Acciones directas */}
                  <div className="space-y-2">
                    <Button
                      variant="accent"
                      size="sm"
                      icon={Sparkles}
                      iconRight={ArrowRight}
                      className="w-full justify-between"
                      onClick={() =>
                        onNavigate?.(
                          'programa',
                          selectedRow.semanaPrograma
                            ? { semanaId: selectedRow.semanaPrograma.id }
                            : undefined
                        )
                      }
                    >
                      {selectedRow.semanaPrograma
                        ? 'Abrir en Programa S-140'
                        : 'Importar EPUB en Programa'}
                    </Button>

                    {(selectedRow.semanaPrograma || selectedRow.semanaFallback) && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={CalendarDays}
                        className="w-full"
                        onClick={() =>
                          onNavigate?.('semanal', {
                            semanaId: (
                              selectedRow.semanaPrograma || selectedRow.semanaFallback
                            ).id,
                          })
                        }
                      >
                        Ver en Vista Semanal
                      </Button>
                    )}

                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Plus}
                        className="w-full"
                        onClick={() =>
                          handleOpenCrear({
                            fecha_efectiva: selectedRow.mondayIso,
                            semana_id: selectedRow.semanaPrograma?.id || '',
                          })
                        }
                      >
                        Agendar evento esta semana
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Tarjeta 2: Próximos eventos */}
              <div className="pt-4 border-t border-border/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-text3">
                    Próximos eventos
                  </span>
                  <span className="text-[10px] font-mono text-text3">
                    {proximosResumen.length}
                  </span>
                </div>

                {proximosResumen.length === 0 ? (
                  <p className="text-xs text-text3">
                    No hay eventos futuros programados.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {proximosResumen.map(({ evt, startIso, etiquetaRelativa }) => {
                      const meta = getMetaTipo(evt.tipo_evento)
                      return (
                        <button
                          key={evt.id}
                          type="button"
                          onClick={() => handleSaltarAFecha(startIso)}
                          className="w-full text-left p-2.5 rounded-xl bg-surface hover:bg-surface-alt border border-border transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text1 truncate">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
                              />
                              <span className="truncate">{evt.titulo_evento}</span>
                            </span>
                            <span className="text-[10px] font-mono text-text3 shrink-0">
                              {etiquetaRelativa}
                            </span>
                          </div>
                          <div className="text-[11px] text-text3 pl-3.5">
                            {startIso ? formatFechaLegible(startIso, true) : 'Sin fecha'}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          /* ── MODO 2: AGENDA AGRUPADA (PRÓXIMOS / PASADOS) ── */
          <div className="p-4 sm:p-5 space-y-6">
            {eventosFiltrados.length === 0 ? (
              <EmptyState
                icon={CalendarIcon}
                title="No hay eventos para este filtro"
                description="Prueba seleccionando otra categoría o agenda un nuevo evento en el calendario."
              />
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
                    <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-text2">
                      Próximos y en curso ({agendaClasificada.proximos.length})
                    </h3>
                  </div>

                  {agendaClasificada.proximos.length === 0 ? (
                    <p className="text-xs text-text3 py-2">
                      No hay eventos próximos programados.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {agendaClasificada.proximos.map(({ evt, etiquetaRelativa }) => {
                        const metaTipo = getMetaTipo(evt.tipo_evento)
                        const semAsociada = findSemanaForEvento(evt)
                        const esVisita =
                          evt.tipo_evento === 'visita_sc' ||
                          evt.tipo_evento === 'visita_sucursal'
                        const esRegional = evt.tipo_evento === 'asamblea_regional'
                        const fechaInicioEvt = evt.fecha_efectiva || evt.fecha_original

                        return (
                          <div
                            key={evt.id}
                            onClick={() => handleOpenEditar(evt)}
                            className="p-4 rounded-2xl bg-surface-alt/55 hover:bg-surface-alt border border-border flex flex-col justify-between gap-3 transition-colors cursor-pointer"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`w-2 h-2 rounded-full ${metaTipo.dotClass}`}
                                  />
                                  <span className="text-[11px] font-medium text-text2">
                                    {metaTipo.label}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="info" size="xs">
                                    {etiquetaRelativa}
                                  </Badge>
                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation()
                                        handleDeleteInternal(evt.id, evt.titulo_evento)
                                      }}
                                      className="text-text3 hover:text-red-500 transition-colors cursor-pointer p-1"
                                      title="Eliminar evento"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <h4 className="font-display text-base font-medium text-text1">
                                {evt.titulo_evento}
                              </h4>

                              {evt.tipo_evento === 'asamblea_circuito' &&
                                (evt.subtipo_evento || evt.datos_programa?.subtipo) && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-purple-700 dark:text-purple-300">
                                    <Badge variant="purple" size="xs">
                                      {getMetaSubtipoAsamblea(
                                        evt.subtipo_evento || evt.datos_programa?.subtipo
                                      )?.shortLabel || 'Asamblea de Circuito'}
                                    </Badge>
                                    {evt.datos_programa?.anio_servicio && (
                                      <span className="font-mono text-[10px] text-text3">
                                        {evt.datos_programa.anio_servicio}
                                      </span>
                                    )}
                                  </div>
                                )}

                              {esVisita && evt.nombre_visitante && (
                                <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                                  <span>{evt.nombre_visitante}</span>
                                </div>
                              )}

                              {evt.tipo_evento === 'reunion_desplazada' ? (
                                <p className="text-xs text-amber-600 dark:text-amber-400">
                                  {formatFechaCortaNotion(evt.fecha_original)} →{' '}
                                  <span className="font-medium">
                                    {formatFechaCortaNotion(evt.fecha_efectiva)}
                                  </span>
                                  {evt.hora_efectiva ? ` · ${evt.hora_efectiva}` : ''}
                                </p>
                              ) : esRegional && fechaInicioEvt ? (
                                <p className="text-xs text-sky-600 dark:text-sky-400 font-medium">
                                  {formatFechaCortaNotion(fechaInicioEvt)} →{' '}
                                  {formatFechaCortaNotion(addDaysIso(fechaInicioEvt, 2))} · 3 días
                                  {evt.hora_efectiva || evt.datos_programa?.hora_inicio
                                    ? ` · ${formatearHoraAsamblea12(
                                        evt.hora_efectiva || evt.datos_programa?.hora_inicio
                                      )}`
                                    : ''}
                                </p>
                              ) : (
                                <p className="text-xs text-text3">
                                  {fechaInicioEvt
                                    ? formatFechaLegible(fechaInicioEvt, true)
                                    : 'Fecha por confirmar'}
                                  {(evt.tipo_evento === 'asamblea_circuito' ||
                                    evt.tipo_evento === 'conmemoracion') &&
                                  (evt.hora_efectiva || evt.datos_programa?.hora_inicio)
                                    ? ` · ${formatearHoraAsamblea12(
                                        evt.hora_efectiva || evt.datos_programa?.hora_inicio
                                      )}`
                                    : ''}
                                </p>
                              )}

                              {evt.lugar && (
                                <div className="flex items-center gap-1.5 text-xs text-text2">
                                  <MapPin className="w-3.5 h-3.5 text-text3 shrink-0" />
                                  <span className="truncate">{evt.lugar}</span>
                                </div>
                              )}

                              {evt.descripcion && (
                                <p className="text-xs text-text3 line-clamp-2">
                                  {evt.descripcion.replace(/\[VISITANTE:[^\]]+\]/, '').trim()}
                                </p>
                              )}
                            </div>

                            {semAsociada && (
                              <div className="pt-2 border-t border-border/60 flex justify-end">
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation()
                                    onNavigate?.('programa', { semanaId: semAsociada.id })
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
                                >
                                  <span>Abrir en Programa S-140</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {agendaClasificada.pasados.length > 0 && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setMostrarPasados(prev => !prev)}
                      className="w-full flex items-center justify-between border-b border-border/70 pb-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-text3 hover:text-text1 cursor-pointer"
                    >
                      <span>Eventos pasados ({agendaClasificada.pasados.length})</span>
                      {mostrarPasados ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {mostrarPasados && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 opacity-80">
                        {agendaClasificada.pasados.map(({ evt }) => {
                          const metaTipo = getMetaTipo(evt.tipo_evento)
                          const semAsociada = findSemanaForEvento(evt)
                          const fechaInicioEvt = evt.fecha_efectiva || evt.fecha_original
                          return (
                            <div
                              key={evt.id}
                              onClick={() => handleOpenEditar(evt)}
                              className="p-3.5 rounded-2xl bg-surface-alt/40 hover:bg-surface-alt border border-border flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 text-[11px] text-text3">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${metaTipo.dotClass}`}
                                  />
                                  <span>{metaTipo.shortLabel}</span>
                                  <span>·</span>
                                  <span>
                                    {fechaInicioEvt
                                      ? formatFechaLegible(fechaInicioEvt, true)
                                      : 'Sin fecha'}
                                  </span>
                                </div>
                                <div className="text-xs font-semibold text-text1 truncate">
                                  {evt.titulo_evento}
                                </div>
                              </div>
                              {semAsociada && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation()
                                    onNavigate?.('programa', { semanaId: semAsociada.id })
                                  }}
                                  className="text-[11px] font-medium text-accent hover:underline shrink-0 cursor-pointer"
                                >
                                  Programa →
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ── SIDE-SHEET PARA CREAR / EDITAR / VER EVENTO ── */}
      <Sheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        width="sm"
        title={
          canEdit
            ? editingEvento
              ? 'Detalles del evento'
              : 'Nuevo evento'
            : 'Detalles del evento'
        }
        footer={
          canEdit ? (
            <div className="flex items-center justify-between w-full">
              {editingEvento ? (
                <button
                  type="button"
                  onClick={() =>
                    handleDeleteInternal(editingEvento.id, eventoForm.titulo_evento)
                  }
                  className="inline-flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 dark:hover:text-red-400 font-medium py-1.5 px-2 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSheetOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  variant="accent"
                  size="sm"
                  loading={savingEventos}
                  onClick={handleSaveInternal}
                >
                  {editingEvento ? 'Guardar' : 'Agendar'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end w-full">
              <Button variant="outline" size="sm" onClick={() => setSheetOpen(false)}>
                Cerrar
              </Button>
            </div>
          )
        }
      >
        <form onSubmit={handleSaveInternal} className="space-y-1 text-xs">
          <div className="flex items-center gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800/70">
            <input
              type="text"
              disabled={!canEdit}
              value={eventoForm.titulo_evento}
              onChange={e =>
                setEventoForm(prev => ({ ...prev, titulo_evento: e.target.value }))
              }
              placeholder="Título del evento"
              className="w-full text-base font-semibold text-text1 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 bg-transparent focus:outline-none disabled:opacity-90"
              required
            />
            <span
              className={`w-3 h-3 rounded-xs shrink-0 ${
                metaTipoSeleccionado.dotClass || 'bg-emerald-500'
              }`}
              title={metaTipoSeleccionado.label}
            />
          </div>

          <div className="py-3 border-b border-zinc-100 dark:border-zinc-800/70 flex items-center gap-3">
            <Tag className="w-4 h-4 text-text3 shrink-0" />
            <div className="flex-1 min-w-0">
              {canEdit ? (
                <Select
                  size="sm"
                  variant="ghost"
                  aria-label="Tipo de evento"
                  value={eventoForm.tipo_evento}
                  onChange={e => {
                    const tipo = e.target.value
                    const opt = tiposEvento.find(t => t.id === tipo)
                    const fechaActualForm =
                      eventoForm.fecha_efectiva || eventoForm.fecha_original || hoyIso
                    programaReqIdRef.current++
                    setProgramaStatus('idle')
                    setProgramaMsg('')
                    setEventoForm(prev => {
                      const titulosDef = [
                        ...tiposEvento.map(t => t.label),
                        'Conmemoración de la muerte de Cristo',
                      ]
                      const esTituloAutoAsamb =
                        prev.titulo_evento?.startsWith('Asamblea de Circuito:') ||
                        prev.titulo_evento?.startsWith('Asamblea Regional:')
                      const mantener =
                        prev.titulo_evento &&
                        !titulosDef.includes(prev.titulo_evento) &&
                        !esTituloAutoAsamb
                      const fechaBase = prev.fecha_original || prev.fecha_efectiva
                      const nuevoTituloDefault =
                        tipo === 'conmemoracion'
                          ? 'Conmemoración de la muerte de Cristo'
                          : opt?.label || prev.titulo_evento
                      const nuevaHora =
                        tipo === 'asamblea_circuito'
                          ? '09:40'
                          : tipo === 'asamblea_regional'
                          ? '09:20'
                          : tipo === 'conmemoracion'
                          ? prev.hora_efectiva || '19:00'
                          : prev.hora_efectiva
                      return {
                        ...prev,
                        tipo_evento: tipo,
                        titulo_evento: mantener ? prev.titulo_evento : nuevoTituloDefault,
                        fecha_efectiva:
                          tipo === 'reunion_desplazada' &&
                          prev.fecha_efectiva === prev.fecha_original
                            ? addDaysIso(fechaBase, 1)
                            : fechaBase,
                        hora_efectiva: nuevaHora,
                        nombre_visitante:
                          tipo === 'visita_sc'
                            ? prev.nombre_visitante ||
                              activeConfig?.nombreSuperintendenteCircuito ||
                              ''
                            : prev.nombre_visitante,
                        subtipo_evento: tipo === 'asamblea_circuito' ? prev.subtipo_evento : '',
                        programa_asamblea_id: null,
                        datos_programa: null,
                        lugar:
                          tipo === 'conmemoracion' && !prev.lugar
                            ? activeConfig?.direccionSalon || ''
                            : prev.lugar,
                      }
                    })
                    if (tipo === 'asamblea_regional' && fechaActualForm) {
                      buscarProgramaAsambleaEvento('asamblea_regional', null, fechaActualForm, false)
                    }
                  }}
                  className="font-medium -mx-1.5"
                >
                  {tiposEvento.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <span className="text-xs font-medium text-text1">
                  {metaTipoSeleccionado.label}
                </span>
              )}
            </div>
          </div>

          <div className="py-3.5 border-b border-zinc-100 dark:border-zinc-800/70 flex items-start gap-3">
            <Clock className="w-4 h-4 text-text3 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-2.5">
              {eventoForm.tipo_evento === 'reunion_desplazada' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text3 text-[11px]">Reunión original</span>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={eventoForm.fecha_original}
                      onChange={e =>
                        setEventoForm(prev => ({
                          ...prev,
                          fecha_original: e.target.value,
                        }))
                      }
                      className="bg-zinc-100/80 dark:bg-zinc-800/70 text-text1 text-xs px-2 py-1 rounded-md border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-amber-600 dark:text-amber-400 text-[11px] font-medium">
                      Nueva fecha
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={eventoForm.fecha_efectiva}
                        onChange={e =>
                          setEventoForm(prev => ({
                            ...prev,
                            fecha_efectiva: e.target.value,
                          }))
                        }
                        className="bg-zinc-100/80 dark:bg-zinc-800/70 text-text1 text-xs px-2 py-1 rounded-md border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setTimePickerOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 bg-surface-alt/80 hover:bg-surface-alt text-text1 text-xs px-2.5 py-1 rounded-md border border-border/80 hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed min-w-[84px]"
                      >
                        <Clock className="w-3 h-3 text-text3 shrink-0" />
                        <span
                          className={
                            eventoForm.hora_efectiva ? 'font-mono font-medium' : 'text-text3'
                          }
                        >
                          {eventoForm.hora_efectiva
                            ? `${formatHora12(eventoForm.hora_efectiva)} ${
                                parseInt(eventoForm.hora_efectiva.split(':')[0] || '0', 10) >= 12
                                  ? 'PM'
                                  : 'AM'
                              }`
                            : 'Hora'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text2">
                      {eventoForm.tipo_evento === 'asamblea_regional' ? 'Inicio' : 'Fecha'}
                    </span>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={eventoForm.fecha_efectiva || eventoForm.fecha_original}
                      onChange={e => {
                        const val = e.target.value
                        const prevPeriodo = eventoForm.datos_programa?.anio_servicio
                        const nuevoPeriodo = val
                          ? calcularPeriodoAsamblea(eventoForm.tipo_evento, val).periodo
                          : ''
                        setEventoForm(prev => ({
                          ...prev,
                          fecha_original: val,
                          fecha_efectiva: val,
                        }))
                        if (
                          eventoForm.tipo_evento === 'asamblea_circuito' &&
                          eventoForm.subtipo_evento &&
                          val &&
                          nuevoPeriodo !== prevPeriodo
                        ) {
                          buscarProgramaAsambleaEvento(
                            'asamblea_circuito',
                            eventoForm.subtipo_evento,
                            val,
                            false
                          )
                        } else if (
                          eventoForm.tipo_evento === 'asamblea_regional' &&
                          val &&
                          nuevoPeriodo !== prevPeriodo
                        ) {
                          buscarProgramaAsambleaEvento('asamblea_regional', null, val, false)
                        }
                      }}
                      className="bg-zinc-100/80 dark:bg-zinc-800/70 text-text1 text-xs px-2.5 py-1 rounded-md border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 focus:outline-none"
                      required
                    />
                  </div>

                  {(eventoForm.tipo_evento === 'asamblea_circuito' ||
                    eventoForm.tipo_evento === 'asamblea_regional' ||
                    eventoForm.tipo_evento === 'conmemoracion') && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-text2">
                        {eventoForm.tipo_evento === 'conmemoracion' ? 'Hora' : 'Hora de inicio'}
                      </span>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setTimePickerOpen(true)}
                        aria-label="Seleccionar hora de inicio del evento"
                        className="inline-flex items-center justify-center gap-1.5 bg-surface-alt/80 hover:bg-surface-alt text-text1 text-xs px-2.5 py-1 rounded-md border border-border/80 hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed min-w-[96px]"
                      >
                        <Clock
                          className={`w-3 h-3 shrink-0 ${
                            eventoForm.tipo_evento === 'asamblea_regional'
                              ? 'text-sky-500'
                              : eventoForm.tipo_evento === 'conmemoracion'
                              ? 'text-rose-500'
                              : 'text-purple-500'
                          }`}
                        />
                        <span
                          className={
                            eventoForm.hora_efectiva ? 'font-mono font-medium' : 'text-text3'
                          }
                        >
                          {eventoForm.hora_efectiva
                            ? formatearHoraAsamblea12(eventoForm.hora_efectiva)
                            : eventoForm.tipo_evento === 'asamblea_regional'
                            ? '9:20 a. m.'
                            : eventoForm.tipo_evento === 'conmemoracion'
                            ? '7:00 p. m.'
                            : '9:40 a. m.'}
                        </span>
                      </button>
                    </div>
                  )}

                  {eventoForm.tipo_evento === 'asamblea_regional' && fechaBaseForm && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-text2 pt-0.5">
                      <span className="text-text3">Fin (3 días)</span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium">
                          {formatFechaCortaNotion(addDaysIso(fechaBaseForm, 2))}
                        </span>
                        <span className="text-[10px] font-mono text-text3">3d</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] text-text3 leading-snug">{textoImpactoReunion}</p>
            </div>
          </div>

          {(eventoForm.tipo_evento === 'asamblea_circuito' ||
            eventoForm.tipo_evento === 'asamblea_regional' ||
            eventoForm.tipo_evento === 'conmemoracion') && (
            <div className="py-3 border-b border-zinc-100 dark:border-zinc-800/70 flex items-center gap-3">
              <MapPin
                className={`w-4 h-4 shrink-0 ${
                  eventoForm.tipo_evento === 'asamblea_regional'
                    ? 'text-sky-500'
                    : eventoForm.tipo_evento === 'conmemoracion'
                    ? 'text-rose-500'
                    : 'text-purple-500'
                }`}
              />
              <input
                type="text"
                disabled={!canEdit}
                value={eventoForm.lugar}
                onChange={e =>
                  setEventoForm(prev => ({ ...prev, lugar: e.target.value }))
                }
                placeholder={
                  eventoForm.tipo_evento === 'conmemoracion'
                    ? 'Lugar de la Conmemoración (ej. Salón del Reino, dirección...)'
                    : 'Lugar o sede de la asamblea (ej. Salón de Asambleas, dirección...)'
                }
                aria-label="Lugar del evento"
                className="w-full bg-zinc-100/70 dark:bg-zinc-800/60 text-xs text-text1 placeholder:text-text3 px-2.5 py-1.5 rounded-md focus:outline-none focus:ring-1 focus:ring-accent/50 disabled:opacity-80"
              />
            </div>
          )}

          {(eventoForm.tipo_evento === 'asamblea_circuito' ||
            eventoForm.tipo_evento === 'asamblea_regional') && (
            <div className="py-3.5 border-b border-zinc-100 dark:border-zinc-800/70 flex items-start gap-3">
              {eventoForm.tipo_evento === 'asamblea_circuito' ? (
                <Users className="w-4 h-4 text-purple-500 shrink-0 mt-1" />
              ) : (
                <BookOpen className="w-4 h-4 text-sky-500 shrink-0 mt-1" />
              )}
              <div className="flex-1 space-y-2.5 min-w-0">
                {eventoForm.tipo_evento === 'asamblea_circuito' ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-text1">
                        ¿Con quién será esta asamblea? *
                      </span>
                      {fechaBaseForm && (
                        <span className="text-[10px] font-mono text-text3">
                          Año {calcularAnioServicio(fechaBaseForm).anioServicio}
                        </span>
                      )}
                    </div>

                    <div
                      className="grid grid-cols-1 gap-1.5"
                      role="radiogroup"
                      aria-label="Modalidad de Asamblea de Circuito"
                    >
                      {SUBTIPOS_ASAMBLEA_CIRCUITO.map(opt => {
                        const selected = eventoForm.subtipo_evento === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={!canEdit}
                            onClick={() => {
                              setEventoForm(prev => ({
                                ...prev,
                                subtipo_evento: opt.id,
                              }))
                              buscarProgramaAsambleaEvento(
                                'asamblea_circuito',
                                opt.id,
                                fechaBaseForm,
                                false
                              )
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl border transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              selected
                                ? 'bg-purple-500/12 border-purple-500/50 text-text1 ring-1 ring-purple-500/25'
                                : 'bg-surface-alt/50 border-border hover:border-purple-500/30 hover:bg-surface-alt text-text2'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-text1">{opt.label}</span>
                              <span
                                className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'border-purple-500 bg-purple-500'
                                    : 'border-zinc-400 dark:border-zinc-600'
                                }`}
                              >
                                {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-text1">
                      Programa oficial de Asamblea Regional
                    </span>
                    {fechaBaseForm && (
                      <span className="text-[10px] font-mono text-text3">
                        Año {calcularPeriodoAsamblea('asamblea_regional', fechaBaseForm).periodo}
                      </span>
                    )}
                  </div>
                )}

                {/* Estado de carga / vista previa del programa oficial de JW.org */}
                {(eventoForm.tipo_evento === 'asamblea_regional' || eventoForm.subtipo_evento) && (
                  <div className="rounded-xl border border-border bg-surface-alt/60 overflow-hidden">
                    {programaStatus === 'loading' ? (
                      <div className="p-3 flex items-center gap-2 text-[11px] text-text2">
                        <Loader2
                          className={`w-3.5 h-3.5 animate-spin shrink-0 ${
                            eventoForm.tipo_evento === 'asamblea_regional'
                              ? 'text-sky-500'
                              : 'text-purple-500'
                          }`}
                        />
                        <span>
                          Cargando programa oficial{' '}
                          {fechaBaseForm
                            ? calcularPeriodoAsamblea(eventoForm.tipo_evento, fechaBaseForm).periodo
                            : ''}{' '}
                          desde JW.org...
                        </span>
                      </div>
                    ) : eventoForm.datos_programa ? (
                      <div className="space-y-2">
                        {obtenerUrlPublicaImagenAsamblea(
                          eventoForm.datos_programa.imagen_storage_path,
                          supabase,
                          eventoForm.datos_programa.imagen_url
                        ) && (
                          <div className="relative w-full aspect-[2/1] bg-zinc-900/20 overflow-hidden">
                            <img
                              src={obtenerUrlPublicaImagenAsamblea(
                                eventoForm.datos_programa.imagen_storage_path,
                                supabase,
                                eventoForm.datos_programa.imagen_url
                              )}
                              alt={eventoForm.datos_programa.tema || 'Ilustración de la asamblea'}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="px-3 pb-2.5 pt-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${
                                eventoForm.tipo_evento === 'asamblea_regional'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-purple-600 dark:text-purple-400'
                              }`}
                            >
                              Programa JW.org · {eventoForm.datos_programa.anio_servicio}
                            </span>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  buscarProgramaAsambleaEvento(
                                    eventoForm.tipo_evento,
                                    eventoForm.subtipo_evento || null,
                                    fechaBaseForm,
                                    true
                                  )
                                }
                                title="Volver a consultar programa en JW.org"
                                className="inline-flex items-center gap-1 text-[10px] text-text3 hover:text-text1 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Actualizar
                              </button>
                            )}
                          </div>
                          {eventoForm.datos_programa.tema && (
                            <p className="text-xs font-semibold text-text1 leading-snug">
                              “{eventoForm.datos_programa.tema}”
                            </p>
                          )}
                          {eventoForm.datos_programa.texto_biblico && (
                            <p className="text-[11px] font-mono text-text2">
                              {eventoForm.datos_programa.texto_biblico}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[10.5px]">
                            {eventoForm.datos_programa.jw_org_url && (
                              <a
                                href={eventoForm.datos_programa.jw_org_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-accent hover:underline"
                              >
                                <span>Ver en JW.org</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                            {eventoForm.datos_programa.pdf_url && (
                              <a
                                href={eventoForm.datos_programa.pdf_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-text2 hover:text-text1 hover:underline"
                              >
                                <span>PDF</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : programaStatus === 'not_published' || programaStatus === 'error' ? (
                      <div className="p-2.5 flex items-start justify-between gap-2 text-[11px]">
                        <div className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="leading-snug">{programaMsg}</span>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              buscarProgramaAsambleaEvento(
                                eventoForm.tipo_evento,
                                eventoForm.subtipo_evento || null,
                                fechaBaseForm,
                                true
                              )
                            }
                            className="shrink-0 text-[10.5px] font-medium text-accent hover:underline cursor-pointer"
                          >
                            Reintentar
                          </button>
                        )}
                      </div>
                    ) : (
                      canEdit && (
                        <div className="p-2.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-text3">Programa oficial no cargado aún</span>
                          <button
                            type="button"
                            onClick={() =>
                              buscarProgramaAsambleaEvento(
                                eventoForm.tipo_evento,
                                eventoForm.subtipo_evento || null,
                                fechaBaseForm,
                                false
                              )
                            }
                            className="inline-flex items-center gap-1 text-accent font-medium hover:underline cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Cargar desde JW.org
                          </button>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {(eventoForm.tipo_evento === 'visita_sc' ||
            eventoForm.tipo_evento === 'visita_sucursal') && (
            <div className="py-3.5 border-b border-zinc-100 dark:border-zinc-800/70 flex items-start gap-3">
              <Briefcase className="w-4 h-4 text-text3 shrink-0 mt-1" />
              <div className="flex-1 space-y-2.5">
                <input
                  type="text"
                  disabled={!canEdit}
                  value={eventoForm.nombre_visitante}
                  onChange={e =>
                    setEventoForm(prev => ({ ...prev, nombre_visitante: e.target.value }))
                  }
                  placeholder={
                    eventoForm.tipo_evento === 'visita_sc'
                      ? 'Nombre del Superintendente de Circuito *'
                      : 'Nombre del Representante de Sucursal *'
                  }
                  className="w-full bg-zinc-100/70 dark:bg-zinc-800/60 text-xs text-text1 placeholder:text-text3 px-2.5 py-1.5 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500/50"
                  required
                />

                <label className="flex items-center gap-2 cursor-pointer text-text2 hover:text-text1 select-none text-[11px]">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={eventoForm.oracion_visitante}
                    onChange={e =>
                      setEventoForm(prev => ({
                        ...prev,
                        oracion_visitante: e.target.checked,
                      }))
                    }
                    className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>Realiza la oración final en el S-140</span>
                </label>
              </div>
            </div>
          )}

          <div className="py-3.5 flex items-start gap-3">
            <AlignLeft className="w-4 h-4 text-text3 shrink-0 mt-1" />
            <textarea
              rows={3}
              disabled={!canEdit}
              value={eventoForm.descripcion}
              onChange={e =>
                setEventoForm(prev => ({ ...prev, descripcion: e.target.value }))
              }
              placeholder={
                canEdit ? 'Añadir descripción o nota...' : 'Sin notas adicionales'
              }
              className="w-full text-xs text-text1 placeholder:text-text3 bg-transparent focus:outline-none resize-none leading-relaxed"
            />
          </div>
        </form>
      </Sheet>

      <TimePickerModal
        isOpen={timePickerOpen}
        onClose={() => setTimePickerOpen(false)}
        initialTime={
          eventoForm.hora_efectiva ||
          (eventoForm.tipo_evento === 'asamblea_circuito'
            ? '09:40'
            : eventoForm.tipo_evento === 'asamblea_regional'
            ? '09:20'
            : eventoForm.tipo_evento === 'conmemoracion'
            ? '19:00'
            : activeConfig?.horaReunionEntreSemana || '19:30')
        }
        baseHourStr={
          eventoForm.tipo_evento === 'asamblea_circuito'
            ? '09:40'
            : eventoForm.tipo_evento === 'asamblea_regional'
            ? '09:20'
            : eventoForm.tipo_evento === 'conmemoracion'
            ? '19:00'
            : activeConfig?.horaReunionEntreSemana || '19:30'
        }
        title={
          eventoForm.tipo_evento === 'asamblea_circuito' ||
          eventoForm.tipo_evento === 'asamblea_regional'
            ? 'Hora de inicio de la asamblea'
            : eventoForm.tipo_evento === 'conmemoracion'
            ? 'Hora de la Conmemoración'
            : 'Hora de la reunión desplazada'
        }
        subtitle={eventoForm.titulo_evento || 'Ajuste de horario'}
        onConfirm={hora24 => {
          setEventoForm(prev => ({ ...prev, hora_efectiva: hora24 }))
          setTimePickerOpen(false)
        }}
      />
    </div>
  )
}

export default CalendarioEventos
