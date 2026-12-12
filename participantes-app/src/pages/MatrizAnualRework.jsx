import { memo, useState, useMemo, useCallback, useRef, useEffect } from 'react'
import {
  Search,
  X,
  RotateCcw,
  CalendarDays,
  LayoutGrid,
  Users,
  AlertCircle,
  Clock,
  CheckCircle2,
  ArrowUpDown,
  SlidersHorizontal,
  GripHorizontal,
  ChevronUp,
  ChevronDown,
} from 'lucide-react'
import { MESES } from '../lib/fechas'
import { usePersonasQuery, useParticipacionesQuery } from '../core/queries/useAppQueries'
import { useConfiguracion } from '../hooks/useConfiguracion'
import { useEventosReunion } from '../hooks/useEventosReunion'
import { useEnvironment } from '../hooks/useEnvironment'
import {
  EMPTY_RECS_REWORK,
  MES_ABBR_REWORK,
  MONTH_WINDOWS,
  TIPOS_ORDEN_ANC,
  TIPOS_ORDEN_MAT,
  TIPOS_ORDEN_TODOS,
  buildMatrizReworkIndex,
  calcularKpisMatriz,
  filtrarRegistrosPorAnio,
  formatCellBadges,
  getAniosDisponibles,
  getInitials,
  getMesIndicesVentana,
  getTipoMeta,
  normalizarTipoMatriz,
  ordenarPersonasMatriz,
} from '../lib/matrizReworkUtils'
import { SkeletonMatrizAnual } from '../components/Skeleton'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Tooltip } from '../components/ui/Tooltip'
import { EmptyState } from '../components/ui/EmptyState'
import { MatrizReworkCellModal } from '../components/matriz/MatrizReworkCellModal'

const MESES_INICIAL = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const STORAGE_KEY_TOP_PANEL = 'matriz_rework_top_panel_height'
const STORAGE_KEY_FILTROS = 'matriz_rework_show_filtros'
const DEFAULT_TOP_PANEL_HEIGHT = 128
const SNAP_COLLAPSE_THRESHOLD = 48
const MAX_TOP_PANEL_HEIGHT = 220

function loadTopPanelHeight() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_TOP_PANEL_HEIGHT
    }
    const raw = window.localStorage.getItem(STORAGE_KEY_TOP_PANEL)
    if (raw === null) return DEFAULT_TOP_PANEL_HEIGHT
    const parsed = Number(raw)
    if (Number.isNaN(parsed)) return DEFAULT_TOP_PANEL_HEIGHT
    if (parsed < SNAP_COLLAPSE_THRESHOLD) return 0
    return Math.min(MAX_TOP_PANEL_HEIGHT, Math.round(parsed))
  } catch {
    return DEFAULT_TOP_PANEL_HEIGHT
  }
}

function saveTopPanelHeight(value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY_TOP_PANEL, String(value))
    }
  } catch {
    // ignore storage errors
  }
}

function loadBoolPref(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback
    const raw = window.localStorage.getItem(key)
    if (raw === null) return fallback
    return raw === 'true'
  } catch {
    return fallback
  }
}

function saveBoolPref(key, value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, String(Boolean(value)))
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Fila memoizada completamente desacoplada del estado de hover del puntero.
 * El resaltado de fila, columna y celda activa ocurre 100% vía CSS (0 re-renders).
 */
const MatrixReworkRow = memo(function MatrixReworkRow({
  persona,
  rowIdx,
  visibleMonthIndices,
  total,
  tiposDist,
  showDay,
  isCurrentYearSelected,
  currentMonthIdx,
  ultimaParticipacion,
  focusedColIdx,
  getCeldaRegistros,
  onClickCell,
}) {
  const isFemenino = persona.sexo === 'F'

  return (
    <tr>
      {/* Columna Participante (Sticky Left) */}
      <td
        data-sticky-col="left"
        className="sticky left-0 z-20 px-3.5 py-2 border-r border-border bg-surface shadow-[4px_0_12px_-2px_rgba(0,0,0,0.06)] dark:shadow-[4px_0_14px_-2px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 border ${
              isFemenino
                ? 'bg-purple-500/10 text-purple-700 border-purple-500/25 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40'
                : 'bg-blue-500/10 text-blue-700 border-blue-500/25 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40'
            }`}
          >
            {getInitials(persona.nombre)}
          </div>
          <div className="min-w-0 flex flex-col">
            <span className="font-medium text-text1 text-xs truncate">{persona.nombre}</span>
            <span className="font-mono text-[10px] text-text3 truncate">
              {persona.clave} · {persona.estatus}
            </span>
          </div>
        </div>
      </td>

      {/* Columnas de meses visibles */}
      {visibleMonthIndices.map((mi, colPos) => {
        const mesNombre = MESES[mi]
        const recs = getCeldaRegistros(persona.clave, mesNombre)
        const isKeyboardFocused = focusedColIdx === mi
        const isFutureEmpty = isCurrentYearSelected && mi > currentMonthIdx && recs.length === 0

        const { visible, overflowCount, tooltipText } = formatCellBadges(recs, 3)

        return (
          <td
            key={mesNombre}
            data-col={mi}
            data-kbd-focus={isKeyboardFocused ? 'true' : undefined}
            data-rework-cell={`${rowIdx}-${colPos}`}
            onClick={() => onClickCell(persona, mi)}
            title={tooltipText || `${mesNombre}: sin participaciones`}
            className="relative px-1.5 py-1.5 text-center cursor-pointer border-r border-border/50 min-h-[48px] h-[48px] align-middle"
          >
            {recs.length === 0 ? (
              isFutureEmpty ? (
                <span className="inline-block w-6 h-5 rounded-md border border-dashed border-border/75 align-middle" />
              ) : (
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-zinc-300/80 dark:bg-zinc-700/70 select-none" />
              )
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-1">
                {visible.map(item => (
                  <span
                    key={item.id}
                    className={`inline-flex items-center justify-center h-5 px-1.5 rounded-md border text-[10px] font-mono font-semibold leading-none select-none shadow-2xs ${item.badgeClass}`}
                  >
                    <span>{item.code}</span>
                    {showDay && recs.length === 1 && item.day && (
                      <span className="ml-1 opacity-70 font-normal">·{item.day}</span>
                    )}
                  </span>
                ))}
                {overflowCount > 0 && (
                  <span className="inline-flex items-center justify-center h-5 px-1.5 rounded-md border border-border bg-surface-alt text-text2 text-[10px] font-mono font-semibold leading-none select-none">
                    {`+${overflowCount}`}
                  </span>
                )}
              </div>
            )}
          </td>
        )
      })}

      {/* Columna Total + mini barra de distribución por rol */}
      <td
        data-total-col=""
        className="px-2.5 py-2 text-center border-l border-border bg-surface-alt/35"
      >
        <div className="flex flex-col items-center gap-1">
          <span
            className={`inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full text-xs font-mono ${
              total > 0
                ? 'bg-surface text-text1 font-semibold border border-border shadow-2xs'
                : 'text-text3'
            }`}
          >
            {total || '—'}
          </span>
          {total > 0 && tiposDist.length > 0 && (
            <div
              className="w-12 h-1 rounded-full overflow-hidden flex bg-border/60"
              title={tiposDist.map(d => `${d.code}: ${d.count}`).join(' · ')}
            >
              {tiposDist.map(d => (
                <span
                  key={d.code}
                  className={`h-full ${d.barClass}`}
                  style={{ width: `${(d.count / total) * 100}%` }}
                />
              ))}
            </div>
          )}
        </div>
      </td>

      {/* Columna Última vez */}
      <td className="px-3 py-2 text-right whitespace-nowrap border-l border-border/60">
        {ultimaParticipacion?.alertaRezago ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{ultimaParticipacion.textoUltimaVez}</span>
          </span>
        ) : (
          <span className="text-[11px] font-mono text-text3">
            {ultimaParticipacion?.textoUltimaVez || '—'}
          </span>
        )}
      </td>
    </tr>
  )
})

const MobileReworkPersonaCard = memo(function MobileReworkPersonaCard({
  persona,
  visibleMonthIndices,
  isCurrentYearSelected,
  currentMonthIdx,
  getCeldaRegistros,
  total,
  tiposDist,
  ultimaInfo,
  onOpenCell,
}) {
  return (
    <div className="bg-surface border border-border rounded-2xl p-3.5 shadow-2xs space-y-2.5">
      <button
        type="button"
        onClick={() => onOpenCell(persona, currentMonthIdx)}
        className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 border ${
              persona.sexo === 'F'
                ? 'bg-purple-500/10 text-purple-700 border-purple-500/25 dark:bg-purple-950/40 dark:text-purple-300'
                : 'bg-blue-500/10 text-blue-700 border-blue-500/25 dark:bg-blue-950/40 dark:text-blue-300'
            }`}
          >
            {getInitials(persona.nombre)}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-text1 truncate leading-tight">
              {persona.nombre}
            </div>
            <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
              <span className="text-[10px] font-mono text-text3 bg-surface-alt px-1.5 py-0.2 rounded border border-border">
                {persona.clave}
              </span>
              <span className="text-[11px] text-text2 truncate">{persona.estatus}</span>
              {ultimaInfo?.alertaRezago && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[10px] font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25">
                  <Clock className="w-2.5 h-2.5" />
                  {ultimaInfo.textoUltimaVez}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0 gap-1">
          <span
            className={`inline-flex items-center justify-center min-w-7 h-6 px-2 rounded-full text-xs font-mono font-bold ${
              total === 0
                ? 'bg-surface-alt text-text3'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {total}
          </span>
          {total > 0 && tiposDist.length > 0 && (
            <div className="w-10 h-1 rounded-full overflow-hidden flex bg-border/60">
              {tiposDist.map(d => (
                <span
                  key={d.code}
                  className={`h-full ${d.barClass}`}
                  style={{ width: `${(d.count / total) * 100}%` }}
                />
              ))}
            </div>
          )}
        </div>
      </button>

      {/* Píldoras mensuales usando MESES[mi] */}
      <div
        className={`grid gap-1 pt-1.5 border-t border-border/70 ${
          visibleMonthIndices.length <= 6 ? 'grid-cols-6' : 'grid-cols-6 sm:grid-cols-12'
        }`}
      >
        {visibleMonthIndices.map(mi => {
          const mesNombre = MESES[mi]
          const recs = getCeldaRegistros(persona.clave, mesNombre)
          const count = recs.length
          const isCurrent = isCurrentYearSelected && mi === currentMonthIdx
          const firstMeta = count > 0 ? getTipoMeta(recs[0].tipo) : null

          const pillClass =
            count > 0
              ? firstMeta.badgeClass
              : 'bg-surface-alt/65 text-text3 border-border/70'

          return (
            <button
              key={mesNombre}
              type="button"
              onClick={() => onOpenCell(persona, mi)}
              aria-label={`${persona.nombre} - ${mesNombre} (${count} asignaciones)`}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border transition-transform active:scale-95 cursor-pointer select-none ${pillClass} ${
                isCurrent ? 'ring-1 ring-accent ring-offset-1 ring-offset-surface' : ''
              }`}
            >
              <span
                className={`text-[9px] font-mono leading-none ${
                  isCurrent ? 'font-bold underline decoration-accent' : 'opacity-75'
                }`}
              >
                {MESES_INICIAL[mi]}
              </span>
              <span className="text-[10px] font-mono font-bold leading-tight mt-1 truncate max-w-full">
                {count === 0
                  ? '·'
                  : count === 1
                    ? firstMeta.code
                    : `${firstMeta.code}+${count - 1}`}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
})

export default function MatrizAnualRework({ onNavigate }) {
  const { isDesktop } = useEnvironment()
  const { config } = useConfiguracion()
  const { eventos } = useEventosReunion()

  const {
    data: allPersonas = [],
    isLoading: loadingP,
    error: errP,
    refetch: refetchP,
  } = usePersonasQuery()

  const {
    data: rawRegistros = [],
    isLoading: loadingR,
    error: errR,
    refetch: refetchR,
  } = useParticipacionesQuery()

  const loading = loadingP || loadingR
  const fetchError = errP?.message || errR?.message || null

  const personas = useMemo(
    () => allPersonas.filter(p => p.activo),
    [allPersonas]
  )

  const registros = useMemo(
    () =>
      [...rawRegistros].sort((a, b) =>
        String(a.fecha || '').localeCompare(String(b.fecha || ''))
      ),
    [rawRegistros]
  )

  const currentYearStr = String(new Date().getFullYear())
  const currentMonthIdx = useMemo(() => new Date().getMonth(), [])

  const aniosDisponibles = useMemo(
    () => getAniosDisponibles(registros, config?.anioEnCurso),
    [registros, config?.anioEnCurso]
  )

  const defaultYear =
    config?.anioEnCurso && /^\d{4}$/.test(String(config.anioEnCurso).trim())
      ? String(config.anioEnCurso).trim()
      : currentYearStr

  const [selectedYearOverride, setSelectedYearOverride] = useState(null)
  const selectedYear = selectedYearOverride ?? defaultYear

  const [monthWindow, setMonthWindow] = useState('full')
  const [tab, setTab] = useState('todos')
  const [search, setSearch] = useState('')
  const [sexoFil, setSexoFil] = useState('')
  const [ancEstatusFil, setAncEstatusFil] = useState('')
  const [filtroActividad, setFiltroActividad] = useState('todos')
  const [sortBy, setSortBy] = useState('nombre_asc')
  const [showDay, setShowDay] = useState(false)
  const [tiposDesactivados, setTiposDesactivados] = useState(() => new Set())

  // Panel superior redimensionable (solo título + KPIs, nunca oculta los filtros)
  const [topPanelHeight, setTopPanelHeight] = useState(loadTopPanelHeight)
  const [isDraggingPanel, setIsDraggingPanel] = useState(false)
  const topPanelRef = useRef(null)
  const lastOpenTopHeightRef = useRef(
    topPanelHeight > 0 ? topPanelHeight : DEFAULT_TOP_PANEL_HEIGHT
  )
  const isTopCollapsed = topPanelHeight === 0

  // Toggle opcional para la fila secundaria de chips y badges de asignación
  const [showFiltros, setShowFiltros] = useState(() => loadBoolPref(STORAGE_KEY_FILTROS, true))

  const [modalState, setModalState] = useState({
    open: false,
    persona: null,
    mesIdx: 0,
  })

  // Navegación por teclado (desacoplada del hover del mouse)
  const [focusedCell, setFocusedCell] = useState(null) // { rowIdx, colPos }
  const containerRef = useRef(null)
  const tableRef = useRef(null)
  const lastHoverColRef = useRef(null)

  const visibleMonthIndices = useMemo(
    () => getMesIndicesVentana(monthWindow, currentMonthIdx),
    [monthWindow, currentMonthIdx]
  )

  const isCurrentYearSelected = selectedYear === currentYearStr
  const focusedMesIdx = focusedCell !== null ? visibleMonthIndices[focusedCell.colPos] : null

  useEffect(() => {
    const table = tableRef.current
    if (!table) return
    if (focusedMesIdx !== null && focusedMesIdx !== undefined) {
      table.dataset.hoverCol = String(focusedMesIdx)
    } else if (lastHoverColRef.current === null) {
      delete table.dataset.hoverCol
    }
  }, [focusedMesIdx])

  // Delegated hover: 1 único listener en <tbody>, cero setState -> 60-120fps fluidos
  const handleTableMouseOver = useCallback(e => {
    const td = e.target?.closest?.('td[data-col]')
    const nextCol = td ? td.dataset.col : null
    if (nextCol === lastHoverColRef.current) return
    lastHoverColRef.current = nextCol
    const table = tableRef.current
    if (!table) return
    if (nextCol !== null) {
      table.dataset.hoverCol = nextCol
    } else {
      delete table.dataset.hoverCol
    }
  }, [])

  const handleTableMouseLeave = useCallback(() => {
    lastHoverColRef.current = null
    const table = tableRef.current
    if (!table) return
    if (focusedMesIdx !== null && focusedMesIdx !== undefined) {
      table.dataset.hoverCol = String(focusedMesIdx)
    } else {
      delete table.dataset.hoverCol
    }
  }, [focusedMesIdx])

  const commitTopPanelHeight = useCallback(nextHeight => {
    const clamped =
      nextHeight < SNAP_COLLAPSE_THRESHOLD
        ? 0
        : Math.min(MAX_TOP_PANEL_HEIGHT, Math.round(nextHeight))
    if (clamped > 0) lastOpenTopHeightRef.current = clamped
    setTopPanelHeight(clamped)
    saveTopPanelHeight(clamped)
  }, [])

  const handleToggleTopPanel = useCallback(() => {
    if (isTopCollapsed) {
      const restore = Math.max(
        SNAP_COLLAPSE_THRESHOLD,
        Math.min(MAX_TOP_PANEL_HEIGHT, lastOpenTopHeightRef.current || DEFAULT_TOP_PANEL_HEIGHT)
      )
      commitTopPanelHeight(restore)
    } else {
      lastOpenTopHeightRef.current = topPanelHeight
      commitTopPanelHeight(0)
    }
  }, [isTopCollapsed, topPanelHeight, commitTopPanelHeight])

  const handleResizePointerDown = useCallback(
    e => {
      if (e.button !== 0) return
      if (e.target?.closest?.('button')) return
      e.preventDefault()

      const startY = e.clientY
      const startHeight = topPanelHeight
      let latestHeight = startHeight
      setIsDraggingPanel(true)

      const onPointerMove = moveEvent => {
        const delta = moveEvent.clientY - startY
        const raw = Math.max(0, Math.min(MAX_TOP_PANEL_HEIGHT, startHeight + delta))
        latestHeight = raw < SNAP_COLLAPSE_THRESHOLD ? 0 : Math.round(raw)
        if (topPanelRef.current) {
          topPanelRef.current.style.height = `${latestHeight}px`
        }
      }

      const onPointerUp = () => {
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
        window.removeEventListener('pointercancel', onPointerUp)
        setIsDraggingPanel(false)
        commitTopPanelHeight(latestHeight)
      }

      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
      window.addEventListener('pointercancel', onPointerUp)
    },
    [topPanelHeight, commitTopPanelHeight]
  )

  const handleResizeKeyDown = useCallback(
    e => {
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        commitTopPanelHeight(Math.max(0, topPanelHeight - 24))
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        const base = topPanelHeight === 0 ? SNAP_COLLAPSE_THRESHOLD : topPanelHeight + 24
        commitTopPanelHeight(Math.min(MAX_TOP_PANEL_HEIGHT, base))
      } else if (e.key === 'Home') {
        e.preventDefault()
        commitTopPanelHeight(DEFAULT_TOP_PANEL_HEIGHT)
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        handleToggleTopPanel()
      }
    },
    [topPanelHeight, commitTopPanelHeight, handleToggleTopPanel]
  )

  const toggleShowFiltros = useCallback(() => {
    setShowFiltros(prev => {
      const next = !prev
      saveBoolPref(STORAGE_KEY_FILTROS, next)
      return next
    })
  }, [])

  // Registros filtrados por año y por tipos activos
  const registrosAnio = useMemo(
    () => filtrarRegistrosPorAnio(registros, selectedYear),
    [registros, selectedYear]
  )

  const registrosFiltrados = useMemo(() => {
    if (tiposDesactivados.size === 0) return registrosAnio
    return registrosAnio.filter(r => !tiposDesactivados.has(normalizarTipoMatriz(r.tipo)))
  }, [registrosAnio, tiposDesactivados])

  const {
    byClaveMes: matrizIndex,
    totalByClave,
    tiposCountByClave,
  } = useMemo(() => buildMatrizReworkIndex(registrosFiltrados), [registrosFiltrados])

  const getCeldaRegistros = useCallback(
    (clave, mesNombre) => matrizIndex.get(clave)?.get(mesNombre) || EMPTY_RECS_REWORK,
    [matrizIndex]
  )

  const getTotalPersona = useCallback(
    clave => totalByClave.get(clave) || 0,
    [totalByClave]
  )

  // Recencia histórica real sobre todos los registros
  const ultimaParticipacionPorClave = useMemo(() => {
    const hoy = new Date()
    const hoyMid = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 59, 59)
    const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(
      hoy.getDate()
    ).padStart(2, '0')}`
    const porClave = new Map()

    for (const r of registros) {
      if (!r?.clave) continue
      let fechaObj = null
      if (r.fecha && typeof r.fecha === 'string') {
        if (r.fecha > hoyIso) continue
        const parsed = new Date(`${r.fecha}T12:00:00`)
        if (!Number.isNaN(parsed.getTime())) fechaObj = parsed
      } else if (r.mes) {
        const mIdx = MESES.indexOf(r.mes)
        if (mIdx >= 0 && mIdx <= hoy.getMonth()) {
          fechaObj = new Date(hoy.getFullYear(), mIdx, 15, 12, 0, 0)
        }
      }
      if (!fechaObj) continue
      const prev = porClave.get(r.clave)
      if (!prev || fechaObj > prev) porClave.set(r.clave, fechaObj)
    }

    const result = new Map()
    for (const p of personas) {
      const lastDate = porClave.get(p.clave)
      if (!lastDate) {
        result.set(p.clave, {
          mesesSinParticipar: null,
          textoUltimaVez: 'Sin registro',
          alertaRezago: true,
        })
        continue
      }
      const diffDays = Math.max(0, Math.floor((hoyMid - lastDate) / (1000 * 60 * 60 * 24)))
      if (diffDays < 7) {
        result.set(p.clave, {
          mesesSinParticipar: 0,
          textoUltimaVez: 'Esta semana',
          alertaRezago: false,
        })
      } else if (diffDays < 30) {
        const sem = Math.max(1, Math.floor(diffDays / 7))
        result.set(p.clave, {
          mesesSinParticipar: 0,
          textoUltimaVez: `Hace ${sem} sem`,
          alertaRezago: false,
        })
      } else {
        const meses = Math.max(1, Math.floor(diffDays / 30))
        result.set(p.clave, {
          mesesSinParticipar: meses,
          textoUltimaVez: meses === 1 ? 'Hace 1 mes' : `Hace ${meses} meses`,
          alertaRezago: meses >= 2,
        })
      }
    }
    return result
  }, [personas, registros])

  const todosCount = personas.length
  const matCount = useMemo(() => personas.filter(p => p.lista === 'Mat').length, [personas])
  const ancCount = useMemo(() => personas.filter(p => p.lista === 'Anc/SM').length, [personas])

  const tabBasePersonas = useMemo(() => {
    const q = search.trim().toLowerCase()
    return personas.filter(p => {
      if (tab === 'mat' && p.lista !== 'Mat') return false
      if (tab === 'anc' && p.lista !== 'Anc/SM') return false
      if (
        q &&
        !String(p.nombre || '').toLowerCase().includes(q) &&
        !String(p.clave || '').toLowerCase().includes(q)
      ) {
        return false
      }
      if (sexoFil && p.sexo !== sexoFil) return false
      if (ancEstatusFil && p.estatus !== ancEstatusFil) return false
      return true
    })
  }, [personas, tab, search, sexoFil, ancEstatusFil])

  const kpis = useMemo(
    () => calcularKpisMatriz(tabBasePersonas, totalByClave, ultimaParticipacionPorClave),
    [tabBasePersonas, totalByClave, ultimaParticipacionPorClave]
  )

  const activePersonas = useMemo(() => {
    const filtered = tabBasePersonas.filter(p => {
      if (filtroActividad === 'sin_participacion') {
        return (totalByClave.get(p.clave) || 0) === 0
      }
      if (filtroActividad === 'rezagados') {
        return Boolean(ultimaParticipacionPorClave.get(p.clave)?.alertaRezago)
      }
      return true
    })
    return ordenarPersonasMatriz(filtered, sortBy, totalByClave, ultimaParticipacionPorClave)
  }, [tabBasePersonas, filtroActividad, sortBy, totalByClave, ultimaParticipacionPorClave])

  const totalesMesVisibles = useMemo(() => {
    const counts = new Array(12).fill(0)
    let grandTotal = 0
    for (const p of activePersonas) {
      grandTotal += totalByClave.get(p.clave) || 0
      for (const mi of visibleMonthIndices) {
        const list = matrizIndex.get(p.clave)?.get(MESES[mi])
        if (list?.length) counts[mi] += list.length
      }
    }
    return { counts, grandTotal }
  }, [activePersonas, totalByClave, visibleMonthIndices, matrizIndex])

  const tiposBarraActivos =
    tab === 'anc'
      ? TIPOS_ORDEN_ANC
      : tab === 'mat'
        ? TIPOS_ORDEN_MAT
        : TIPOS_ORDEN_TODOS

  const toggleTipo = useCallback(code => {
    setTiposDesactivados(prev => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }, [])

  const secondaryFiltersCount =
    (filtroActividad !== 'todos' ? 1 : 0) +
    (sexoFil ? 1 : 0) +
    (ancEstatusFil ? 1 : 0) +
    (tiposDesactivados.size > 0 ? 1 : 0)

  const hasActiveFilters = Boolean(search || secondaryFiltersCount > 0)

  const handleResetFilters = useCallback(() => {
    setSearch('')
    setSexoFil('')
    setAncEstatusFil('')
    setFiltroActividad('todos')
    setTiposDesactivados(new Set())
  }, [])

  const openCellModal = useCallback((persona, mesIdx) => {
    if (!persona) return
    setModalState({ open: true, persona, mesIdx })
  }, [])

  const handleKeyDown = useCallback(
    e => {
      if (activePersonas.length === 0 || visibleMonthIndices.length === 0) return

      if (e.key === 'Escape') {
        if (focusedCell) {
          e.preventDefault()
          setFocusedCell(null)
        }
        return
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()

        const defaultColPos = Math.max(0, visibleMonthIndices.indexOf(currentMonthIdx))
        const currRow = focusedCell ? focusedCell.rowIdx : 0
        const currColPos = focusedCell ? focusedCell.colPos : defaultColPos

        if (e.key === 'Enter' || e.key === ' ') {
          const persona = activePersonas[currRow]
          const mesIdx = visibleMonthIndices[currColPos] ?? currentMonthIdx
          if (persona) openCellModal(persona, mesIdx)
          return
        }

        let nextRow = currRow
        let nextColPos = currColPos

        if (e.key === 'ArrowUp') nextRow = Math.max(0, currRow - 1)
        if (e.key === 'ArrowDown') nextRow = Math.min(activePersonas.length - 1, currRow + 1)
        if (e.key === 'ArrowLeft') nextColPos = Math.max(0, currColPos - 1)
        if (e.key === 'ArrowRight') {
          nextColPos = Math.min(visibleMonthIndices.length - 1, currColPos + 1)
        }

        setFocusedCell({ rowIdx: nextRow, colPos: nextColPos })

        const cellEl = containerRef.current?.querySelector(
          `[data-rework-cell="${nextRow}-${nextColPos}"]`
        )
        cellEl?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
      }
    },
    [activePersonas, visibleMonthIndices, currentMonthIdx, focusedCell, openCellModal]
  )

  const retryFetch = useCallback(() => {
    refetchP()
    refetchR()
  }, [refetchP, refetchR])

  if (fetchError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 bg-surface border border-border rounded-2xl max-w-lg mx-auto text-center space-y-4">
        <h3 className="text-base font-semibold text-text1">Error de carga</h3>
        <p className="text-xs text-text3 font-mono">{fetchError}</p>
        <Button variant="outline" size="sm" icon={RotateCcw} onClick={retryFetch}>
          Reintentar
        </Button>
      </div>
    )
  }

  const topInfoSection = (
    <div className="space-y-2.5 pb-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-text1">
            Matriz anual
          </h1>
          <Badge variant="neutral" size="sm">
            {personas.length} activos
          </Badge>
        </div>
      </div>

      {/* ── RESUMEN KPIs (4 bloques superiores) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="px-3 py-2.5 rounded-xl bg-surface border border-border shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-text3">
            <span>Cobertura anual</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-lg font-medium text-text1 leading-none">
              {kpis.conParticipacion}
              <span className="text-[11px] font-sans text-text3 ml-1">
                / {kpis.totalPersonas}
              </span>
            </span>
            <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {kpis.coberturaPct}%
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-surface-alt overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${kpis.coberturaPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setFiltroActividad(f =>
              f === 'sin_participacion' ? 'todos' : 'sin_participacion'
            )
          }
          className={`text-left px-3 py-2.5 rounded-xl border shadow-2xs transition-colors cursor-pointer space-y-1 ${
            filtroActividad === 'sin_participacion'
              ? 'bg-amber-500/10 border-amber-500/45 ring-1 ring-amber-500/30'
              : 'bg-surface border-border hover:border-border2'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-text3">
            <span>Sin participaciones</span>
            <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-lg font-medium text-text1 leading-none">
              {kpis.sinParticipacion}
            </span>
            <span className="text-[10px] text-text3 truncate">
              {filtroActividad === 'sin_participacion' ? 'Activo' : 'Filtrar'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFiltroActividad(f => (f === 'rezagados' ? 'todos' : 'rezagados'))}
          className={`text-left px-3 py-2.5 rounded-xl border shadow-2xs transition-colors cursor-pointer space-y-1 ${
            filtroActividad === 'rezagados'
              ? 'bg-rose-500/10 border-rose-500/45 ring-1 ring-rose-500/30'
              : 'bg-surface border-border hover:border-border2'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-text3">
            <span>Rezagados (2+ meses)</span>
            <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-lg font-medium text-text1 leading-none">
              {kpis.rezagados}
            </span>
            <span className="text-[10px] text-text3 truncate">
              {filtroActividad === 'rezagados' ? 'Activo' : 'Priorizar'}
            </span>
          </div>
        </button>

        <div className="px-3 py-2.5 rounded-xl bg-surface border border-border shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-[11px] text-text3">
            <span>Asignaciones registradas</span>
            <LayoutGrid className="w-3.5 h-3.5 text-text3" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-lg font-medium text-text1 leading-none">
              {kpis.totalAsignaciones}
            </span>
            <span className="text-[10px] text-text3">
              Prom. <span className="font-mono text-text2">{kpis.promedioPorPersona}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div
      className={
        isDesktop
          ? `flex flex-col h-[calc(100vh-116px)] min-h-[540px] ${
              isDraggingPanel ? 'select-none cursor-row-resize' : ''
            }`
          : 'space-y-3.5'
      }
    >
      {/* ── PANEL SUPERIOR REDIMENSIONABLE (SOLO TÍTULO + KPIs; NUNCA OCULTA LOS FILTROS) ── */}
      {isDesktop ? (
        <>
          <div
            ref={topPanelRef}
            style={{ height: `${topPanelHeight}px` }}
            aria-hidden={isTopCollapsed}
            className="shrink-0 overflow-hidden"
          >
            <div className="h-full overflow-y-auto overflow-x-hidden pr-0.5">
              {topInfoSection}
            </div>
          </div>

          {/* Barra divisoria redimensionable entre encabezado/KPIs y filtros+matriz */}
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="horizontal"
            aria-label="Redimensionar u ocultar el encabezado y resumen KPIs (arrastra verticalmente o doble clic para restablecer)"
            aria-valuemin={0}
            aria-valuemax={MAX_TOP_PANEL_HEIGHT}
            aria-valuenow={topPanelHeight}
            onPointerDown={handleResizePointerDown}
            onDoubleClick={() => commitTopPanelHeight(DEFAULT_TOP_PANEL_HEIGHT)}
            onKeyDown={handleResizeKeyDown}
            className="group relative shrink-0 h-4 mb-2 flex items-center justify-center cursor-row-resize select-none focus:outline-none"
          >
            <div
              className={`w-full h-px transition-colors ${
                isDraggingPanel
                  ? 'bg-accent'
                  : 'bg-border/80 group-hover:bg-accent/60 group-focus-visible:bg-accent'
              }`}
            />
            <div
              className={`absolute flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-medium shadow-2xs transition-colors ${
                isDraggingPanel
                  ? 'bg-accent text-accent-fg border-accent'
                  : 'bg-surface text-text3 border-border group-hover:border-accent/50 group-hover:text-text1'
              }`}
            >
              <GripHorizontal className="w-3.5 h-3.5" />
              <button
                type="button"
                onClick={handleToggleTopPanel}
                title={
                  isTopCollapsed
                    ? 'Mostrar título y resumen KPIs'
                    : 'Ocultar título y resumen KPIs para ver más celdas'
                }
                aria-label={
                  isTopCollapsed ? 'Mostrar título y resumen KPIs' : 'Ocultar título y resumen KPIs'
                }
                className="inline-flex items-center gap-0.5 hover:text-accent cursor-pointer"
              >
                {isTopCollapsed ? (
                  <>
                    <ChevronDown className="w-3 h-3" />
                    <span>Mostrar resumen</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3 h-3" />
                    <span>Ocultar resumen</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      ) : (
        topInfoSection
      )}

      {/* ── ZONA INFERIOR: FILTROS UNIFICADOS + MATRIZ (SIEMPRE ACCESIBLES) ── */}
      <div className={isDesktop ? 'flex-1 min-h-0 flex flex-col gap-2.5' : 'space-y-3'}>
      {/* ── BARRA UNIFICADA DE NAVEGACIÓN Y FILTROS (DIRECTO SOBRE LA MATRIZ) ── */}
      <div className="shrink-0 p-2.5 sm:p-3 rounded-xl bg-surface border border-border shadow-2xs space-y-2.5">
        {/* Fila 1: Todos los controles principales de navegación siempre visibles y juntos */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pestañas segmentadas */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-surface-alt border border-border text-xs shrink-0">
            {[
              { id: 'todos', label: 'Todos', count: todosCount },
              { id: 'mat', label: 'Mat', count: matCount },
              { id: 'anc', label: 'Anc / SM', count: ancCount },
            ].map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id)
                  setFocusedCell(null)
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-surface text-text1 shadow-2xs border border-border'
                    : 'text-text3 hover:text-text1'
                }`}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>

          {/* Buscador */}
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nombre o clave..."
              icon={Search}
              size="sm"
              className="border-border bg-surface-alt/50"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text3 hover:text-text1 p-0.5 rounded cursor-pointer"
                title="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Selectores de periodo y orden */}
          <div className="w-24 shrink-0">
            <Select
              size="sm"
              aria-label="Seleccionar año"
              value={selectedYear}
              onChange={e => setSelectedYearOverride(e.target.value)}
            >
              {aniosDisponibles.map(y => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
              <option value="ALL">Todos</option>
            </Select>
          </div>

          <div className="w-34 shrink-0">
            <Select
              size="sm"
              aria-label="Ventana de meses"
              value={monthWindow}
              onChange={e => {
                setMonthWindow(e.target.value)
                setFocusedCell(null)
              }}
            >
              {MONTH_WINDOWS.map(w => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-1.5 w-44 shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-text3 shrink-0 hidden xl:block" />
            <Select
              size="sm"
              aria-label="Ordenar participantes"
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
            >
              <option value="nombre_asc">Orden: Nombre A–Z</option>
              <option value="carga_asc">Menor carga ↑</option>
              <option value="carga_desc">Mayor carga ↓</option>
              <option value="rezago_desc">Más rezagados</option>
            </Select>
          </div>

          {/* Toggles visuales */}
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setShowDay(d => !d)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 select-none ${
                showDay
                  ? 'bg-accent-muted-bg text-accent-muted-text border-accent-muted-border font-semibold'
                  : 'bg-surface-alt/70 text-text3 border-border hover:text-text1'
              }`}
              title="Mostrar el día del mes dentro de cada badge cuando hay 1 asignación"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Días</span>
            </button>

            <button
              type="button"
              onClick={toggleShowFiltros}
              aria-expanded={showFiltros}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 select-none ${
                showFiltros || secondaryFiltersCount > 0
                  ? 'bg-surface text-text1 border-border2 shadow-2xs'
                  : 'bg-surface-alt/70 text-text3 border-border hover:text-text1'
              }`}
              title={
                showFiltros
                  ? 'Ocultar chips de filtro y leyenda de asignaciones'
                  : 'Mostrar chips de filtro y leyenda de asignaciones'
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filtros</span>
              {secondaryFiltersCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-accent text-accent-fg text-[10px] font-mono font-semibold leading-none">
                  {secondaryFiltersCount}
                </span>
              )}
              {showFiltros ? (
                <ChevronUp className="w-3 h-3 opacity-75" />
              ) : (
                <ChevronDown className="w-3 h-3 opacity-75" />
              )}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs text-text3 hover:text-text1 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-surface-alt cursor-pointer transition-colors"
                title="Restablecer filtros"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        {/* Fila 2 (colapsable): Chips de filtro rápido + Leyenda interactiva de badges */}
        {showFiltros && (
          <div className="space-y-2 pt-2 border-t border-border/60">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono text-text3 uppercase tracking-wider mr-1">
                Filtro:
              </span>
              <button
                type="button"
                onClick={() => {
                  setFiltroActividad('todos')
                  setSexoFil('')
                  setAncEstatusFil('')
                }}
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  filtroActividad === 'todos' && !sexoFil && !ancEstatusFil
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                    : 'bg-surface-alt text-text3 border-border hover:text-text1'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() =>
                  setFiltroActividad(f =>
                    f === 'sin_participacion' ? 'todos' : 'sin_participacion'
                  )
                }
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  filtroActividad === 'sin_participacion'
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold'
                    : 'bg-surface-alt text-text3 border-border hover:text-text1'
                }`}
              >
                <span>Sin participaciones</span>
                <span className="font-mono text-[10px] opacity-80">{kpis.sinParticipacion}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setFiltroActividad(f => (f === 'rezagados' ? 'todos' : 'rezagados'))
                }
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  filtroActividad === 'rezagados'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 font-semibold'
                    : 'bg-surface-alt text-text3 border-border hover:text-text1'
                }`}
              >
                <span>Rezagados 2m+</span>
                <span className="font-mono text-[10px] opacity-80">{kpis.rezagados}</span>
              </button>

              {(tab === 'mat' || tab === 'todos') && (
                <>
                  <button
                    type="button"
                    onClick={() => setSexoFil(s => (s === 'M' ? '' : 'M'))}
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      sexoFil === 'M'
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40 font-semibold'
                        : 'bg-surface-alt text-text3 border-border hover:text-text1'
                    }`}
                  >
                    Varones
                  </button>
                  <button
                    type="button"
                    onClick={() => setSexoFil(s => (s === 'F' ? '' : 'F'))}
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      sexoFil === 'F'
                        ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40 font-semibold'
                        : 'bg-surface-alt text-text3 border-border hover:text-text1'
                    }`}
                  >
                    Mujeres
                  </button>
                </>
              )}

              {(tab === 'anc' || tab === 'todos') && (
                <>
                  <button
                    type="button"
                    onClick={() => setAncEstatusFil(e => (e === 'Anciano' ? '' : 'Anciano'))}
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      ancEstatusFil === 'Anciano'
                        ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40 font-semibold'
                        : 'bg-surface-alt text-text3 border-border hover:text-text1'
                    }`}
                  >
                    Ancianos
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAncEstatusFil(e =>
                        e === 'Siervo Ministerial' ? '' : 'Siervo Ministerial'
                      )
                    }
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      ancEstatusFil === 'Siervo Ministerial'
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40 font-semibold'
                        : 'bg-surface-alt text-text3 border-border hover:text-text1'
                    }`}
                  >
                    Siervos Ministeriales
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-border/50">
              <span className="text-[10px] font-mono text-text3 uppercase tracking-wider mr-1 select-none">
                Asignaciones:
              </span>
              {tiposBarraActivos.map(code => {
                const meta = getTipoMeta(code)
                const isDeactivated = tiposDesactivados.has(code)
                const tip = isDeactivated
                  ? `${meta.label} (${code}) — Oculto (clic para mostrar)`
                  : `${meta.label} (${code}) — Visible (clic para ocultar)`

                return (
                  <Tooltip key={code} content={tip} side="bottom">
                    <button
                      type="button"
                      onClick={() => toggleTipo(code)}
                      aria-label={tip}
                      className={`inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[10px] font-mono font-semibold border select-none cursor-pointer transition-opacity ${
                        isDeactivated
                          ? 'opacity-30 grayscale line-through border-dashed border-border2 bg-surface-alt text-text3 hover:opacity-65'
                          : `${meta.badgeClass} shadow-2xs`
                      }`}
                    >
                      <span>{code}</span>
                      <span className="hidden xl:inline font-sans font-normal opacity-80">
                        {meta.shortLabel}
                      </span>
                    </button>
                  </Tooltip>
                )
              })}
              {tiposDesactivados.size > 0 && (
                <button
                  type="button"
                  onClick={() => setTiposDesactivados(new Set())}
                  className="ml-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                >
                  Todos
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── CONTENIDO PRINCIPAL: DESKTOP GRID vs MOBILE CARDS ── */}
      {loading ? (
        <SkeletonMatrizAnual rows={9} />
      ) : isDesktop ? (
        <div
          ref={containerRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          aria-label="Matriz anual rework de asignaciones (usa flechas del teclado y Enter para inspeccionar)"
          className="relative isolate flex-1 min-h-0 flex flex-col rounded-2xl border border-border bg-surface overflow-hidden shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <div className="flex-1 min-h-0 overflow-auto">
            <table
              ref={tableRef}
              className="matriz-rework-table w-full text-left text-xs border-collapse min-w-full"
              onMouseLeave={handleTableMouseLeave}
            >
              <thead className="sticky top-0 z-30 bg-surface-alt border-b border-border text-text2 select-none">
                <tr>
                  <th className="sticky left-0 top-0 z-40 w-60 min-w-[220px] px-3.5 py-2 font-mono text-[10px] uppercase tracking-wider bg-surface border-r border-border shadow-[4px_0_12px_-2px_rgba(0,0,0,0.06)] dark:shadow-[4px_0_14px_-2px_rgba(0,0,0,0.45)]">
                    Participante ({activePersonas.length})
                  </th>
                  {visibleMonthIndices.map(mi => {
                    const isCurrent = isCurrentYearSelected && mi === currentMonthIdx
                    const mesTotal = totalesMesVisibles.counts[mi] || 0

                    return (
                      <th
                        key={MESES[mi]}
                        data-col={mi}
                        className={`min-w-[82px] px-1.5 py-1.5 text-center font-mono text-[10px] uppercase tracking-wider border-r border-border/50 bg-surface-alt ${
                          isCurrent ? 'text-accent-muted-text font-bold' : 'text-text3'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <span
                            className={
                              isCurrent
                                ? 'inline-flex items-center px-2 py-0.5 rounded-full bg-accent-muted-bg text-accent-muted-text border border-accent-muted-border'
                                : ''
                            }
                          >
                            {MES_ABBR_REWORK[mi]}
                          </span>
                          <span className="text-[9px] font-normal text-text3 opacity-85">
                            {mesTotal > 0 ? mesTotal : '·'}
                          </span>
                        </div>
                      </th>
                    )
                  })}
                  <th className="w-20 min-w-[76px] px-2 py-2 text-center font-mono text-[10px] uppercase tracking-wider bg-surface-alt border-l border-border">
                    Total
                  </th>
                  <th className="w-32 min-w-[120px] px-3 py-2 text-right font-mono text-[10px] uppercase tracking-wider bg-surface-alt border-l border-border/60">
                    Última vez
                  </th>
                </tr>
              </thead>

              <tbody
                className="divide-y divide-border/50"
                onMouseOver={handleTableMouseOver}
              >
                {activePersonas.length === 0 ? (
                  <tr>
                    <td colSpan={visibleMonthIndices.length + 3} className="py-12 px-4">
                      <EmptyState
                        icon={LayoutGrid}
                        title="Sin participantes para mostrar"
                        description="No hay participantes activos que coincidan con los filtros actuales."
                        action={
                          hasActiveFilters
                            ? {
                                label: 'Limpiar filtros',
                                onClick: handleResetFilters,
                                icon: RotateCcw,
                              }
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  activePersonas.map((p, rowIdx) => {
                    const colIdxFocused =
                      focusedCell?.rowIdx === rowIdx ? focusedMesIdx : null

                    return (
                      <MatrixReworkRow
                        key={p.clave}
                        persona={p}
                        rowIdx={rowIdx}
                        visibleMonthIndices={visibleMonthIndices}
                        total={getTotalPersona(p.clave)}
                        tiposDist={tiposCountByClave.get(p.clave) || EMPTY_RECS_REWORK}
                        showDay={showDay}
                        isCurrentYearSelected={isCurrentYearSelected}
                        currentMonthIdx={currentMonthIdx}
                        ultimaParticipacion={ultimaParticipacionPorClave.get(p.clave)}
                        focusedColIdx={colIdxFocused}
                        getCeldaRegistros={getCeldaRegistros}
                        onClickCell={openCellModal}
                      />
                    )
                  })
                )}
              </tbody>

              {activePersonas.length > 0 && (
                <tfoot className="sticky bottom-0 z-20 bg-surface-alt border-t border-border text-[11px] font-mono text-text2 select-none">
                  <tr>
                    <td className="sticky left-0 z-30 px-3.5 py-2 bg-surface-alt border-r border-border font-semibold text-text1">
                      Total mensual
                    </td>
                    {visibleMonthIndices.map(mi => (
                      <td
                        key={MESES[mi]}
                        className="px-1.5 py-2 text-center border-r border-border/50 font-semibold bg-surface-alt"
                      >
                        {totalesMesVisibles.counts[mi] || '—'}
                      </td>
                    ))}
                    <td className="px-2.5 py-2 text-center border-l border-border font-bold text-text1 bg-surface-alt">
                      {totalesMesVisibles.grandTotal}
                    </td>
                    <td className="px-3 py-2 text-right border-l border-border/60 text-text3 text-[10px] bg-surface-alt">
                      {selectedYear === 'ALL' ? 'Histórico' : selectedYear}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : activePersonas.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl py-12 px-4">
          <EmptyState
            icon={LayoutGrid}
            title="Sin participantes para mostrar"
            description="No hay participantes activos que coincidan con los filtros actuales."
            action={
              hasActiveFilters
                ? {
                    label: 'Limpiar filtros',
                    onClick: handleResetFilters,
                    icon: RotateCcw,
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1 text-[11px] text-text3">
            <span>Toca cualquier mes para inspeccionar sus asignaciones</span>
            <span className="font-mono">{activePersonas.length} personas</span>
          </div>
          <div className="space-y-2.5">
            {activePersonas.map(p => (
              <MobileReworkPersonaCard
                key={p.clave}
                persona={p}
                visibleMonthIndices={visibleMonthIndices}
                isCurrentYearSelected={isCurrentYearSelected}
                currentMonthIdx={currentMonthIdx}
                getCeldaRegistros={getCeldaRegistros}
                total={getTotalPersona(p.clave)}
                tiposDist={tiposCountByClave.get(p.clave) || EMPTY_RECS_REWORK}
                ultimaInfo={ultimaParticipacionPorClave.get(p.clave)}
                onOpenCell={openCellModal}
              />
            ))}
          </div>
        </div>
      )}
      </div>

      {/* ── MODAL REFINADO DE INSPECCIÓN DE CELDA (SOLO LECTURA) ── */}
      <MatrizReworkCellModal
        open={modalState.open}
        onClose={() => setModalState(s => ({ ...s, open: false }))}
        persona={modalState.persona}
        mesIdx={modalState.mesIdx}
        anio={selectedYear}
        onChangeMesIdx={nextIdx => setModalState(s => ({ ...s, mesIdx: nextIdx }))}
        registros={registros}
        totalAnual={modalState.persona ? getTotalPersona(modalState.persona.clave) : 0}
        tiposDist={
          modalState.persona
            ? tiposCountByClave.get(modalState.persona.clave) || EMPTY_RECS_REWORK
            : EMPTY_RECS_REWORK
        }
        ultimaInfo={
          modalState.persona ? ultimaParticipacionPorClave.get(modalState.persona.clave) : null
        }
        eventos={eventos}
        onNavigate={onNavigate}
      />
    </div>
  )
}
