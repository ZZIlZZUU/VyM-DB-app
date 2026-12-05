import { useMemo, useState, useEffect, useCallback } from 'react'
import {
  Calendar,
  BookOpen,
  Music,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  AlertTriangle,
  ShieldCheck,
  ClipboardCheck,
  RotateCcw,
  Clock,
  Briefcase,
  CheckCheck,
  CheckCircle2,
  Sparkles,
  Trash2,
  Eraser,
  MessageSquareText,
  Filter,
} from 'lucide-react'
import {
  SECCION_LABEL,
  ESTADO_REVISION_META,
  normalizarEstadoRevision,
  calcularEstadoSemana,
  evaluarReconfirmacionParte,
  getEventoParaSemana,
} from '../../../lib/conflictosRotacion'
import { mapearHorariosPartesSemana } from '../../../lib/horarios'
import {
  formatFechaLegible,
  formatRangoSemanaPrograma,
  getHoyLocalIso,
  getImpactoEventoSemana,
} from '../../../lib/fechas'
import { Button } from '../../../components/ui/Button'
import { Badge } from '../../../components/ui/Badge'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import FilaParteDesktop from './FilaParteDesktop'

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

export default function ProgramaSplitPaneView({
  semanasPrograma,
  semanasFiltradas,
  partes,
  asignaciones,
  personas,
  historial,
  estadoPorSemanaMap,
  resumenProgresoPrograma,
  eventos,
  config,
  modoLectura,
  filtroEstado,
  setFiltroEstado,
  busquedaParticipante,
  setBusquedaParticipante,
  selectedWeekId,
  onSelectWeek,
  onAsignar,
  onQuitar,
  onIntercambiar,
  onConfirmar,
  onConfirmarTodo,
  onEliminarSemana,
  onLimpiarAsignaciones,
  onCambiarEstadoRevision,
  onCambiarEstadoRevisionPrograma,
  savingRevisionPrograma,
  onRevisarSemana,
  onSugerirSemana,
}) {
  const [seccionFiltro, setSeccionFiltro] = useState('ALL')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [editandoNota, setEditandoNota] = useState(false)
  const [notaDraft, setNotaDraft] = useState('')
  const [savingRevision, setSavingRevision] = useState(false)

  const hoyIso = getHoyLocalIso()

  const activeSemana = useMemo(() => {
    if (semanasFiltradas.length === 0) return null
    return (
      semanasFiltradas.find(s => s.id === selectedWeekId) ||
      semanasFiltradas[0]
    )
  }, [semanasFiltradas, selectedWeekId])

  const activeIndex = useMemo(() => {
    if (!activeSemana) return -1
    return semanasFiltradas.findIndex(s => s.id === activeSemana.id)
  }, [semanasFiltradas, activeSemana])

  const handleSelectWeekSafe = useCallback(
    weekId => {
      setEditandoNota(false)
      onSelectWeek?.(weekId)
    },
    [onSelectWeek]
  )

  // Atajo Alt + ← / → para recorrer semanas rápidamente desde el lienzo
  useEffect(() => {
    if (semanasFiltradas.length <= 1 || activeIndex < 0) return undefined
    function handleKeyDown(e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (isEditableKeyboardTarget(e.target)) return
      if (e.key === 'ArrowLeft' && activeIndex > 0) {
        e.preventDefault()
        handleSelectWeekSafe(semanasFiltradas[activeIndex - 1].id)
      } else if (
        e.key === 'ArrowRight' &&
        activeIndex < semanasFiltradas.length - 1
      ) {
        e.preventDefault()
        handleSelectWeekSafe(semanasFiltradas[activeIndex + 1].id)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [semanasFiltradas, activeIndex, handleSelectWeekSafe])

  // Agrupar semanas filtradas por mes conservando orden cronológico
  const semanasPorMes = useMemo(() => {
    const groups = []
    const byKey = new Map()
    for (const s of semanasFiltradas) {
      const key = s.mes || 'Sin mes'
      if (!byKey.has(key)) {
        const entry = { mes: key, items: [] }
        byKey.set(key, entry)
        groups.push(entry)
      }
      byKey.get(key).items.push(s)
    }
    return groups
  }, [semanasFiltradas])

  // Conteo de coincidencias del buscador por semana para mostrar badge en el rail
  const coincidenciasPorSemana = useMemo(() => {
    const q = busquedaParticipante.trim().toLowerCase()
    const counts = new Map()
    if (!q) return counts
    for (const s of semanasFiltradas) {
      const partesSem = partes.filter(p => p.semana_id === s.id)
      const asigSem = asignaciones.filter(
        a => a.clave && partesSem.some(p => p.id === a.parte_id)
      )
      let hits = 0
      for (const a of asigSem) {
        const per = personas.find(p => p.clave === a.clave)
        if (
          a.clave.toLowerCase().includes(q) ||
          (per?.nombre && per.nombre.toLowerCase().includes(q))
        ) {
          hits++
        }
      }
      counts.set(s.id, hits)
    }
    return counts
  }, [busquedaParticipante, semanasFiltradas, partes, asignaciones, personas])

  // Datos calculados de la semana activa
  const activeContext = useMemo(() => {
    if (!activeSemana) return null
    const entry = estadoPorSemanaMap.get(activeSemana.id)
    const partesSem = partes.filter(p => p.semana_id === activeSemana.id)
    const asigSem = asignaciones.filter(a =>
      partesSem.some(p => p.id === a.parte_id)
    )
    const evento = getEventoParaSemana(activeSemana, eventos)
    const impacto = getImpactoEventoSemana(
      activeSemana,
      eventos,
      config?.diaReunionEntreSemana,
      config?.diaReunionFinSemana
    )
    const histSem = entry?.historial || historial
    const estadoSemana =
      entry?.estado ||
      calcularEstadoSemana(
        activeSemana,
        partesSem,
        asigSem,
        histSem,
        eventos,
        config,
        personas
      )
    const mapaHoras = mapearHorariosPartesSemana(
      {
        ...activeSemana,
        hora_efectiva: impacto?.horaEfectiva,
      },
      partesSem,
      config
    )
    const semanaAsignados = asigSem
      .filter(a => a.clave)
      .map(a => {
        const parteObj = partesSem.find(p => p.id === a.parte_id)
        return {
          id: a.id,
          parte_id: a.parte_id,
          rol: a.rol,
          clave: a.clave,
          tipo: a.rol === 'ayudante' ? 'SMT_AYU' : parteObj?.tipo_asignacion || '',
        }
      })

    const partePresidente = partesSem.find(p => p.tipo_asignacion === 'P')
    const asigPresidente = partePresidente
      ? asigSem.find(a => a.parte_id === partePresidente.id && a.rol === 'principal')
      : null

    return {
      partesSem,
      asigSem,
      evento,
      impacto,
      histSem,
      estadoSemana,
      mapaHoras,
      semanaAsignados,
      clavePresidente: asigPresidente?.clave || null,
      tieneAsignacionesPrevias: asigSem.some(a => Boolean(a.clave)),
    }
  }, [
    activeSemana,
    estadoPorSemanaMap,
    partes,
    asignaciones,
    eventos,
    config,
    historial,
    personas,
  ])

  const openNotaEditor = () => {
    setNotaDraft(activeSemana?.notas_revision || '')
    setEditandoNota(true)
  }

  async function handleEstadoChange(nuevoEstado) {
    if (!activeSemana || !onCambiarEstadoRevision) return
    setSavingRevision(true)
    try {
      const notaActual = editandoNota ? notaDraft.trim() || null : undefined
      await onCambiarEstadoRevision(activeSemana.id, nuevoEstado, notaActual)
    } finally {
      setSavingRevision(false)
    }
  }

  async function handleGuardarNota() {
    if (!activeSemana || !onCambiarEstadoRevision) return
    setSavingRevision(true)
    try {
      const estadoNorm = normalizarEstadoRevision(activeSemana.estado_revision)
      await onCambiarEstadoRevision(
        activeSemana.id,
        estadoNorm,
        notaDraft.trim() || null
      )
      setEditandoNota(false)
    } finally {
      setSavingRevision(false)
    }
  }

  const filterOptions = resumenProgresoPrograma
    ? [
        { id: 'todas', label: 'Todas', count: semanasPrograma.length },
        { id: 'pendientes', label: 'Pendientes', count: resumenProgresoPrograma.semanasPendientes },
        { id: 'alertas', label: 'Alertas', count: resumenProgresoPrograma.semanasConAlertas },
        { id: 'en_revision', label: 'En revisión', count: resumenProgresoPrograma.semanasEnRevision },
        { id: 'verificadas', label: 'Verificadas', count: resumenProgresoPrograma.semanasVerificadas },
      ]
    : []

  const renderRailItem = (s, compact = false) => {
    const est = estadoPorSemanaMap.get(s.id)?.estado || {
      esCancelada: false,
      totalPartes: 0,
      confirmadas: 0,
      asignadas: 0,
      alertasCount: 0,
      faltanAyudantes: 0,
      hayReconfirmaciones: false,
      pct: 0,
      estadoRevision: normalizarEstadoRevision(s.estado_revision),
    }
    const impacto = getImpactoEventoSemana(
      s,
      eventos,
      config?.diaReunionEntreSemana,
      config?.diaReunionFinSemana
    )
    const isActive = activeSemana?.id === s.id
    const esSemanaActual =
      Boolean(s.fecha_inicio && s.fecha_fin) &&
      hoyIso >= String(s.fecha_inicio).slice(0, 10) &&
      hoyIso <= String(s.fecha_fin).slice(0, 10)
    const metaRev = ESTADO_REVISION_META[est.estadoRevision] || ESTADO_REVISION_META.borrador
    const matchCount = coincidenciasPorSemana.get(s.id) || 0

    const barColor = est.esCancelada
      ? 'bg-purple-500/70'
      : est.pct === 100
        ? 'bg-accent'
        : est.pct >= 50
          ? 'bg-amber'
          : 'bg-rose-500/75'

    if (compact) {
      return (
        <button
          key={s.id}
          type="button"
          onClick={() => handleSelectWeekSafe(s.id)}
          className={`shrink-0 flex flex-col gap-1 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer min-w-[175px] ${
            isActive
              ? 'bg-surface border-accent ring-1 ring-accent/25 shadow-xs'
              : 'bg-surface border-border text-text2 hover:border-border2'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-text1 truncate">
              {formatRangoSemanaPrograma(s.fecha_inicio, s.fecha_fin)}
            </span>
            {!est.esCancelada && (
              <span className="text-[10px] font-mono text-text3 shrink-0">
                {est.confirmadas}/{est.totalPartes}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {est.esCancelada ? (
              <Badge variant="purple" size="xs">
                Asamblea
              </Badge>
            ) : (
              <Badge
                variant={metaRev.badgeVariant}
                size="xs"
                dot={est.estadoRevision === 'en_revision'}
              >
                {metaRev.shortLabel}
              </Badge>
            )}
            {esSemanaActual && (
              <Badge variant="success" size="xs">
                Actual
              </Badge>
            )}
          </div>
        </button>
      )
    }

    return (
      <button
        key={s.id}
        type="button"
        onClick={() => handleSelectWeekSafe(s.id)}
        aria-current={isActive ? 'true' : undefined}
        className={`relative w-full text-left rounded-xl border transition-all cursor-pointer overflow-hidden ${
          isActive
            ? 'bg-surface border-accent ring-1 ring-accent/25 shadow-xs'
            : 'bg-surface/80 border-border hover:border-border2 hover:bg-surface'
        }`}
      >
        {isActive && (
          <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent" />
        )}
        <div className="p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-text1 truncate">
                  {formatRangoSemanaPrograma(s.fecha_inicio, s.fecha_fin)}
                </span>
                {esSemanaActual && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-accent-muted-bg text-accent border border-accent-muted-border">
                    Actual
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-text3 truncate mt-0.5">
                {s.capitulo_biblico}
              </div>
            </div>

            {est.esCancelada ? (
              <Badge variant="purple" size="xs">
                Sin reunión
              </Badge>
            ) : (
              <Badge
                variant={metaRev.badgeVariant}
                size="xs"
                dot={est.estadoRevision === 'en_revision'}
                pulse={est.estadoRevision === 'en_revision'}
              >
                {metaRev.shortLabel}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap min-w-0">
              {impacto?.esVisita && !est.esCancelada && (
                <Badge variant="success" size="xs">
                  {impacto.esVisitaSC ? 'Visita SC' : 'Visita Sucursal'}
                </Badge>
              )}
              {impacto?.esDesplazada && !est.esCancelada && (
                <Badge variant="info" size="xs">
                  Desplazada
                </Badge>
              )}
              {!est.esCancelada &&
                (est.alertasCount > 0 || est.faltanAyudantes > 0) && (
                  <Badge variant="warning" size="xs">
                    <AlertTriangle className="w-2.5 h-2.5" />
                    {est.alertasCount + est.faltanAyudantes}
                  </Badge>
                )}
              {!est.esCancelada && est.hayReconfirmaciones && (
                <Badge variant="danger" size="xs">
                  <RotateCcw className="w-2.5 h-2.5" />
                  Reconf.
                </Badge>
              )}
              {matchCount > 0 && (
                <Badge variant="info" size="xs">
                  {matchCount} {matchCount === 1 ? 'parte' : 'partes'}
                </Badge>
              )}
            </div>

            {!est.esCancelada && (
              <span
                className={`text-[11px] font-mono font-semibold shrink-0 ${
                  est.pct === 100 ? 'text-accent' : 'text-text2'
                }`}
              >
                {est.confirmadas}/{est.totalPartes}
              </span>
            )}
          </div>
        </div>

        <div className="h-[3px] w-full bg-border/50 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${est.esCancelada ? 100 : est.pct}%` }}
          />
        </div>
      </button>
    )
  }

  return (
    <div className="space-y-4">
      {/* Barra superior de pulso global del programa */}
      {resumenProgresoPrograma && (
        <div className="p-3.5 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-text1">Pulso del programa:</span>
            <Badge
              variant={
                resumenProgresoPrograma.pctGlobal === 100
                  ? 'success'
                  : resumenProgresoPrograma.pctGlobal >= 50
                    ? 'warning'
                    : 'neutral'
              }
              size="sm"
            >
              {resumenProgresoPrograma.totalAsignaciones}/{resumenProgresoPrograma.totalPartes} confirmadas ({resumenProgresoPrograma.pctGlobal}%)
            </Badge>

            {resumenProgresoPrograma.semanasVerificadas > 0 && (
              <Badge variant="success" size="xs">
                <ShieldCheck className="w-3 h-3" />
                {resumenProgresoPrograma.semanasVerificadas}/{resumenProgresoPrograma.semanasOperativas} verificadas
              </Badge>
            )}

            {resumenProgresoPrograma.semanasEnRevision > 0 && (
              <Badge variant="info" size="xs" dot pulse>
                {resumenProgresoPrograma.semanasEnRevision}{' '}
                {resumenProgresoPrograma.semanasEnRevision === 1
                  ? 'semana en revisión'
                  : 'semanas en revisión'}
              </Badge>
            )}

            {resumenProgresoPrograma.totalAlertas > 0 && (
              <Badge variant="warning" size="xs">
                <AlertTriangle className="w-3 h-3" />
                {resumenProgresoPrograma.totalAlertas}{' '}
                {resumenProgresoPrograma.totalAlertas === 1 ? 'alerta' : 'alertas'}
              </Badge>
            )}
          </div>

          {!modoLectura && resumenProgresoPrograma.semanasOperativas > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                icon={ClipboardCheck}
                loading={savingRevisionPrograma}
                onClick={() => onCambiarEstadoRevisionPrograma?.('en_revision')}
                title="Marcar todas las semanas operativas de esta guía como En revisión"
              >
                Enviar programa a revisión
              </Button>
              <Button
                variant={
                  resumenProgresoPrograma.semanasVerificadas ===
                  resumenProgresoPrograma.semanasOperativas
                    ? 'secondary'
                    : 'accent'
                }
                size="xs"
                icon={ShieldCheck}
                loading={savingRevisionPrograma}
                onClick={() => onCambiarEstadoRevisionPrograma?.('verificada')}
                title="Marcar todas las semanas operativas de esta guía como Verificadas"
              >
                {resumenProgresoPrograma.semanasVerificadas ===
                resumenProgresoPrograma.semanasOperativas
                  ? 'Programa verificado'
                  : 'Verificar programa'}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Contenedor Maestro-Detalle (Split-Pane) */}
      <div className="grid grid-cols-1 lg:grid-cols-[296px_minmax(0,1fr)] xl:grid-cols-[316px_minmax(0,1fr)] gap-4 items-start">
        {/* RAIL IZQUIERDO DE SEMANAS */}
        <aside className="p-3.5 rounded-2xl bg-surface-alt/45 border border-border shadow-2xs space-y-3 lg:sticky lg:top-0 lg:max-h-[calc(100vh-6.5rem)] flex flex-col overflow-hidden">
          {/* Buscador + filtros rápidos */}
          <div className="space-y-2.5 shrink-0">
            <div className="relative">
              <Input
                size="sm"
                icon={Search}
                value={busquedaParticipante}
                onChange={e => setBusquedaParticipante(e.target.value)}
                placeholder="Buscar participante en guía..."
                aria-label="Buscar participante en el programa"
                className="pr-7"
              />
              {busquedaParticipante && (
                <button
                  type="button"
                  onClick={() => setBusquedaParticipante('')}
                  aria-label="Limpiar búsqueda de participante"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-text3 hover:text-text1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {filterOptions.map(f => {
                const active = filtroEstado === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroEstado(f.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent text-accent-fg border-accent shadow-2xs'
                        : 'bg-surface border-border text-text2 hover:text-text1 hover:border-border2'
                    }`}
                  >
                    <span>{f.label}</span>
                    <span
                      className={`font-mono text-[10px] px-1 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'text-text3'
                      }`}
                    >
                      {f.count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Lista Desktop agrupada por mes */}
          <div className="hidden lg:block flex-1 overflow-y-auto overscroll-contain pr-1 space-y-4">
            {semanasFiltradas.length === 0 ? (
              <div className="p-4 rounded-xl bg-surface border border-border text-center text-xs text-text3 space-y-2">
                <p>Sin semanas que coincidan.</p>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setFiltroEstado('todas')
                    setBusquedaParticipante('')
                  }}
                >
                  Limpiar filtros
                </Button>
              </div>
            ) : (
              semanasPorMes.map(group => (
                <div key={group.mes} className="space-y-2">
                  <div className="px-1 text-[11px] font-mono font-semibold uppercase tracking-wider text-text3 flex items-center justify-between">
                    <span>{group.mes}</span>
                    <span>{group.items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {group.items.map(s => renderRailItem(s, false))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tira horizontal en pantallas < lg */}
          <div className="lg:hidden flex items-stretch gap-2 overflow-x-auto pb-1 scrollbar-none">
            {semanasFiltradas.length === 0 ? (
              <div className="w-full p-3 rounded-xl bg-surface border border-border text-center text-xs text-text3">
                Sin semanas que coincidan con el filtro.
              </div>
            ) : (
              semanasFiltradas.map(s => renderRailItem(s, true))
            )}
          </div>
        </aside>

        {/* LIENZO DERECHO ENFOCADO EN LA SEMANA ACTIVA */}
        <div className="min-w-0 @container">
          {!activeSemana || !activeContext ? (
            <div className="bg-surface border border-border rounded-2xl py-12 px-6 text-center space-y-3 shadow-2xs">
              <p className="text-sm font-medium text-text1">
                Ninguna semana coincide con los filtros aplicados
              </p>
              <p className="text-xs text-text3">
                Limpia el filtro de estado o la búsqueda de participante para volver a ver las semanas.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFiltroEstado('todas')
                  setBusquedaParticipante('')
                }}
              >
                Limpiar filtros
              </Button>
            </div>
          ) : (
            (() => {
              const {
                partesSem,
                asigSem,
                evento,
                impacto,
                histSem,
                estadoSemana,
                mapaHoras,
                semanaAsignados,
                clavePresidente,
                tieneAsignacionesPrevias,
              } = activeContext

              const cancelaEntreSemana = impacto?.cancelaEntreSemana || false
              const esVisitaSC = impacto?.esVisitaSC ?? evento?.tipo_evento === 'visita_sc'
              const esVisitaSucursal =
                impacto?.esVisitaSucursal ?? evento?.tipo_evento === 'visita_sucursal'
              const esVisita = impacto?.esVisita ?? (esVisitaSC || esVisitaSucursal)
              const nombreVisitante =
                impacto?.nombreVisitante ||
                (esVisita
                  ? evento?.nombre_visitante ||
                    (esVisitaSC
                      ? 'Superintendente de Circuito'
                      : 'Representante de la Sucursal')
                  : null)

              const {
                totalPartes,
                confirmadas,
                hayReconfirmaciones,
                alertasCount,
                faltanAyudantes,
                pct,
              } = estadoSemana

              const estadoRevision = normalizarEstadoRevision(
                activeSemana.estado_revision
              )
              const metaRevision =
                ESTADO_REVISION_META[estadoRevision] || ESTADO_REVISION_META.borrador

              const TIPOS_SOLO_VISUAL = [
                'SMT_VACIO',
                'ORACION',
                'CONCLU',
                ...(esVisita ? ['LEBC'] : []),
              ]
              const partesContables = partesSem.filter(
                p => !TIPOS_SOLO_VISUAL.includes(p.tipo_asignacion)
              )
              const hayAsignaciones = estadoSemana.asignadas > 0
              const todasAsignadas =
                totalPartes > 0 && estadoSemana.asignadas === totalPartes
              const todasSugeridas =
                totalPartes > 0 &&
                partesContables.every(p => {
                  if (esVisita && p.tipo_asignacion === 'EBC_CON') return true
                  if (
                    esVisita &&
                    p.tipo_asignacion === 'ORACION_C' &&
                    impacto?.oracionVisitante !== false
                  ) {
                    return true
                  }
                  const asigP = asigSem.find(
                    a => a.parte_id === p.id && a.rol === 'principal'
                  )
                  return asigP?.clave && asigP.sugerido_por_app === true
                })

              const mostrarBotonRevisar =
                !cancelaEntreSemana &&
                totalPartes > 0 &&
                (confirmadas < totalPartes || hayReconfirmaciones) &&
                (hayAsignaciones || todasSugeridas)

              const progressBarColor = cancelaEntreSemana
                ? 'bg-purple-500/70'
                : pct === 100
                  ? 'bg-accent'
                  : pct >= 50
                    ? 'bg-amber'
                    : 'bg-rose-500/75'

              const mostrarBannerRevision =
                !cancelaEntreSemana &&
                (estadoRevision === 'en_revision' ||
                  Boolean(activeSemana.notas_revision) ||
                  editandoNota)

              const seccionesVisibles =
                seccionFiltro === 'ALL'
                  ? SECCIONES_ORDEN
                  : SECCIONES_ORDEN.filter(sec => sec === seccionFiltro)

              const isPartPendingOrAlert = p => {
                if (
                  p.tipo_asignacion === 'CONCLU' ||
                  p.tipo_asignacion === 'ORACION' ||
                  p.tipo_asignacion === 'SMT_VACIO'
                ) {
                  return false
                }
                if (esVisita && (p.tipo_asignacion === 'EBC_CON' || p.tipo_asignacion === 'LEBC')) {
                  return false
                }
                const asigP = asigSem.find(
                  a => a.parte_id === p.id && a.rol === 'principal'
                )
                const asigA = asigSem.find(
                  a => a.parte_id === p.id && a.rol === 'ayudante'
                )
                if (
                  esVisita &&
                  p.tipo_asignacion === 'ORACION_C' &&
                  impacto?.oracionVisitante !== false &&
                  !asigP?.clave
                ) {
                  return false
                }
                if (!asigP?.clave) return true
                if (p.requiere_ayudante && !asigA?.clave) return true
                const { necesitaReconfirmar } = evaluarReconfirmacionParte(
                  p,
                  asigP,
                  asigA,
                  histSem
                )
                if (necesitaReconfirmar || !asigP?.confirmado) return true
                return false
              }

              return (
                <div
                  id={`programa-semana-${activeSemana.id}`}
                  className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs"
                >
                  {/* Cabecera enfocada de la semana */}
                  <div className="bg-surface-alt/60 border-b border-border/80">
                    <div className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Calendar className="w-4 h-4 text-accent shrink-0" />
                          <h3 className="font-display text-lg font-medium text-text1 tracking-tight">
                            {formatRangoSemanaPrograma(
                              activeSemana.fecha_inicio,
                              activeSemana.fecha_fin
                            )}
                          </h3>
                          {cancelaEntreSemana ? (
                            <Badge variant="purple" size="sm">
                              Sin reunión ordinaria
                            </Badge>
                          ) : (
                            <>
                              <Badge
                                variant={metaRevision.badgeVariant}
                                size="xs"
                                dot={estadoRevision === 'en_revision'}
                                pulse={estadoRevision === 'en_revision'}
                              >
                                {estadoRevision === 'verificada' && (
                                  <ShieldCheck className="w-3 h-3" />
                                )}
                                {metaRevision.label}
                              </Badge>
                              <Badge
                                variant={
                                  pct === 100
                                    ? 'success'
                                    : pct >= 50
                                      ? 'warning'
                                      : 'neutral'
                                }
                                size="sm"
                              >
                                {confirmadas}/{totalPartes} confirmadas
                              </Badge>
                              {alertasCount > 0 && (
                                <Badge variant="warning" size="xs">
                                  <AlertTriangle className="w-3 h-3" />
                                  {alertasCount}{' '}
                                  {alertasCount === 1 ? 'alerta' : 'alertas'}
                                </Badge>
                              )}
                              {faltanAyudantes > 0 && (
                                <Badge variant="warning" size="xs">
                                  {faltanAyudantes} sin ayudante
                                </Badge>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-3 flex-wrap text-xs text-text3 font-mono">
                          <span className="inline-flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 opacity-60" />
                            <span>{activeSemana.capitulo_biblico}</span>
                          </span>
                          {!cancelaEntreSemana && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {[
                                activeSemana.cancion_apertura,
                                activeSemana.cancion_vc,
                                activeSemana.cancion_cierre,
                              ]
                                .filter(Boolean)
                                .map((c, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 font-mono text-[11px] bg-surface text-text2 px-2 py-0.5 rounded-md border border-border"
                                  >
                                    <Music className="w-3 h-3 text-text3" />
                                    {c}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Navegación Anterior/Siguiente + Estado de revisión */}
                      <div className="flex items-center gap-2 flex-wrap shrink-0 min-w-0">
                        <div className="inline-flex items-center rounded-lg border border-border bg-surface overflow-hidden shrink-0">
                          <button
                            type="button"
                            disabled={activeIndex <= 0}
                            onClick={() =>
                              handleSelectWeekSafe(
                                semanasFiltradas[activeIndex - 1].id
                              )
                            }
                            title="Semana anterior (Alt + ←)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-text2 hover:text-text1 hover:bg-surface-alt disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span>Anterior</span>
                          </button>
                          <span className="px-2 text-[11px] font-mono text-text3 border-x border-border">
                            {activeIndex + 1}/{semanasFiltradas.length}
                          </span>
                          <button
                            type="button"
                            disabled={activeIndex >= semanasFiltradas.length - 1}
                            onClick={() =>
                              handleSelectWeekSafe(
                                semanasFiltradas[activeIndex + 1].id
                              )
                            }
                            title="Semana siguiente (Alt + →)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-text2 hover:text-text1 hover:bg-surface-alt disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                          >
                            <span>Siguiente</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {!modoLectura &&
                          !cancelaEntreSemana &&
                          onCambiarEstadoRevision && (
                            <div className="w-[132px] shrink-0">
                              <Select
                                size="xs"
                                value={estadoRevision}
                                disabled={savingRevision}
                                onChange={e => handleEstadoChange(e.target.value)}
                                aria-label="Estado de revisión de la semana"
                              >
                                <option value="borrador">Borrador</option>
                                <option value="en_revision">En revisión</option>
                                <option value="verificada">Verificada</option>
                              </Select>
                            </div>
                          )}
                      </div>
                    </div>

                    {/* Barra de filtro por sección y pendientes dentro de la semana */}
                    {!cancelaEntreSemana && (
                      <div className="px-4 py-2 border-t border-border/60 bg-surface/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-1 flex-wrap">
                          {SECCION_FILTROS.map(sf => {
                            const active = seccionFiltro === sf.id
                            return (
                              <button
                                key={sf.id}
                                type="button"
                                onClick={() => setSeccionFiltro(sf.id)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-accent-muted-bg text-accent border border-accent-muted-border'
                                    : 'text-text2 hover:text-text1 hover:bg-surface-alt/70 border border-transparent'
                                }`}
                              >
                                {sf.label}
                              </button>
                            )
                          })}
                        </div>

                        <label className="inline-flex items-center gap-1.5 text-[11px] text-text2 cursor-pointer select-none">
                          <Filter className="w-3 h-3 text-text3" />
                          <input
                            type="checkbox"
                            checked={soloPendientes}
                            onChange={e => setSoloPendientes(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-border2 text-accent focus:ring-accent cursor-pointer"
                          />
                          <span>Solo pendientes / sin asignar</span>
                        </label>
                      </div>
                    )}

                    {/* Barra de progreso fina */}
                    <div className="h-[3px] w-full bg-border/50 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${progressBarColor}`}
                        style={{
                          width: `${cancelaEntreSemana ? 100 : pct}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Cuerpo de la semana seleccionada */}
                  <div className="px-5 py-4 space-y-5">
                    {cancelaEntreSemana ? (
                      <div className="space-y-4">
                        {tieneAsignacionesPrevias && !modoLectura && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-amber-900 dark:text-amber-200">
                            <div className="flex items-start gap-2.5">
                              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                              <div>
                                <p className="text-xs font-semibold">
                                  Esta semana cuenta con asignaciones guardadas previamente
                                </p>
                                <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                                  Debido a {impacto.tituloEvento}, no se celebrará la reunión ordinaria de entre semana.
                                </p>
                              </div>
                            </div>
                            <Button
                              variant="danger"
                              size="xs"
                              icon={Trash2}
                              onClick={() => onLimpiarAsignaciones?.(activeSemana.id)}
                              className="shrink-0 self-end sm:self-center"
                            >
                              Limpiar asignaciones
                            </Button>
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-start gap-4 p-5 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/70 dark:border-purple-800/40 text-purple-950 dark:text-purple-100">
                          <div className="p-3 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 shrink-0">
                            <Calendar className="w-6 h-6" />
                          </div>
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-200/60 dark:bg-purple-800/60 text-purple-900 dark:text-purple-200">
                                {impacto.esAsamblea
                                  ? impacto.evento?.tipo_evento === 'asamblea_regional'
                                    ? 'Asamblea Regional'
                                    : 'Asamblea de Circuito'
                                  : 'Reunión Cancelada'}
                              </span>
                              {impacto.fechaEfectiva && (
                                <span className="text-xs text-text3 font-mono">
                                  {impacto.fechaEfectiva}
                                </span>
                              )}
                            </div>
                            <h4 className="text-base font-bold text-text1">
                              {impacto.tituloEvento}
                            </h4>
                            {(impacto.motivo || impacto.descripcion) && (
                              <p className="text-xs text-text2 leading-relaxed">
                                {impacto.motivo || impacto.descripcion}
                              </p>
                            )}
                            <p className="text-[11px] text-text3 pt-1">
                              Durante esta semana no se programa la reunión de entre semana en la congregación.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        {mostrarBannerRevision && (
                          <div className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-blue-bg/70 border border-blue/25 text-xs">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-blue font-semibold">
                                <ClipboardCheck className="w-4 h-4 shrink-0" />
                                <span>
                                  {estadoRevision === 'en_revision'
                                    ? 'Semana en revisión'
                                    : 'Nota de revisión'}
                                </span>
                                {activeSemana.revisado_por && (
                                  <span className="text-[11px] font-normal text-text3">
                                    · Último cambio por {activeSemana.revisado_por}
                                  </span>
                                )}
                              </div>

                              {!modoLectura && onCambiarEstadoRevision && (
                                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                                  {!editandoNota && (
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      onClick={openNotaEditor}
                                    >
                                      {activeSemana.notas_revision
                                        ? 'Editar nota'
                                        : 'Agregar nota'}
                                    </Button>
                                  )}
                                  {estadoRevision === 'en_revision' && (
                                    <Button
                                      variant="accent"
                                      size="xs"
                                      icon={ShieldCheck}
                                      loading={savingRevision}
                                      onClick={() => handleEstadoChange('verificada')}
                                    >
                                      Marcar verificada
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>

                            {editandoNota && !modoLectura ? (
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                <input
                                  type="text"
                                  value={notaDraft}
                                  onChange={e => setNotaDraft(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') handleGuardarNota()
                                    if (e.key === 'Escape') {
                                      setNotaDraft(activeSemana.notas_revision || '')
                                      setEditandoNota(false)
                                    }
                                  }}
                                  placeholder="Ej: Verificar disponibilidad del conductor o cambiar lector EBC..."
                                  className="flex-1 h-8 px-2.5 rounded-lg border border-border2 bg-surface text-xs text-text1 placeholder:text-text3 focus:border-accent focus:outline-none"
                                />
                                <div className="flex items-center gap-1.5 justify-end">
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    onClick={() => {
                                      setNotaDraft(activeSemana.notas_revision || '')
                                      setEditandoNota(false)
                                    }}
                                  >
                                    Cancelar
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="xs"
                                    loading={savingRevision}
                                    onClick={handleGuardarNota}
                                  >
                                    Guardar nota
                                  </Button>
                                </div>
                              </div>
                            ) : activeSemana.notas_revision ? (
                              <p className="text-xs text-text1 leading-relaxed">
                                {activeSemana.notas_revision}
                              </p>
                            ) : (
                              <p className="text-[11px] text-text2">
                                Esta semana está marcada para verificación antes de emitir el S-140.
                              </p>
                            )}
                          </div>
                        )}

                        {hayReconfirmaciones && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-amber-50/85 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200">
                            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                              <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                              <div>
                                <span className="font-semibold">
                                  Reconfirmaciones pendientes:{' '}
                                </span>
                                <span>
                                  Se modificaron asignaciones ya confirmadas. Actualiza antes de compartir el S-140.
                                </span>
                              </div>
                            </div>
                            {!modoLectura && (
                              <Button
                                variant="danger"
                                size="xs"
                                icon={RotateCcw}
                                onClick={() =>
                                  onConfirmarTodo(activeSemana.id, partesSem, asigSem)
                                }
                                className="shrink-0 self-end sm:self-center"
                              >
                                Reconfirmar semana
                              </Button>
                            )}
                          </div>
                        )}

                        {impacto?.esDesplazada && (
                          <div className="flex items-center gap-2.5 p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50 text-xs text-blue-900 dark:text-blue-200">
                            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            <div>
                              <span className="font-semibold">Reunión desplazada: </span>
                              <span>
                                Esta reunión se llevará a cabo el{' '}
                                {formatFechaLegible(impacto.fechaEfectiva)}{' '}
                                {impacto.horaEfectiva
                                  ? `a las ${impacto.horaEfectiva} hrs`
                                  : ''}
                                .
                              </span>
                            </div>
                          </div>
                        )}

                        {esVisita && (
                          <div className="flex items-start sm:items-center gap-2.5 p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200">
                            <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                            <div>
                              <span className="font-semibold">
                                {esVisitaSC
                                  ? 'Semana de Visita del Superintendente de Circuito'
                                  : 'Semana de Visita de Representante de la Sucursal'}
                                :{' '}
                              </span>
                              <span className="font-medium">{nombreVisitante}</span>
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                                El Estudio Bíblico y su lector se sustituyen por el Discurso de servicio de 30 minutos a cargo de la visita.
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Partes por sección */}
                        {(() => {
                          let renderedSections = 0
                          const blocks = seccionesVisibles.map(sec => {
                            const partesSecRaw = partesSem.filter(p => p.seccion === sec)
                            const partesSec = soloPendientes
                              ? partesSecRaw.filter(isPartPendingOrAlert)
                              : partesSecRaw
                            if (!partesSec.length) return null
                            renderedSections++

                            const secContables = partesSecRaw.filter(
                              p =>
                                p.tipo_asignacion !== 'CONCLU' &&
                                p.tipo_asignacion !== 'ORACION' &&
                                p.tipo_asignacion !== 'SMT_VACIO' &&
                                !(esVisita && p.tipo_asignacion === 'LEBC')
                            )
                            const secConfirmadas = secContables.filter(p => {
                              if (esVisita && p.tipo_asignacion === 'EBC_CON') return true
                              const asigP = asigSem.find(
                                a => a.parte_id === p.id && a.rol === 'principal'
                              )
                              if (
                                esVisita &&
                                p.tipo_asignacion === 'ORACION_C' &&
                                impacto?.oracionVisitante !== false &&
                                !asigP?.clave
                              ) {
                                return true
                              }
                              const asigA = asigSem.find(
                                a => a.parte_id === p.id && a.rol === 'ayudante'
                              )
                              const { necesitaReconfirmar } = evaluarReconfirmacionParte(
                                p,
                                asigP,
                                asigA,
                                histSem
                              )
                              return !!asigP?.confirmado && !necesitaReconfirmar
                            }).length

                            return (
                              <div key={sec} className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/80">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-2 h-2 rounded-full ${
                                        SECCION_DOT[sec] || 'bg-zinc-400'
                                      }`}
                                    />
                                    <span className="text-[11px] font-mono font-semibold text-text2 uppercase tracking-wider">
                                      {SECCION_LABEL[sec]}
                                    </span>
                                  </div>
                                  {secContables.length > 0 && (
                                    <span
                                      className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border ${
                                        secConfirmadas === secContables.length
                                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60'
                                          : 'bg-surface-alt text-text3 border-border'
                                      }`}
                                    >
                                      {secConfirmadas} de {secContables.length} confirmadas
                                    </span>
                                  )}
                                </div>
                                {partesSec.map(parte => (
                                  <FilaParteDesktop
                                    key={parte.id}
                                    parte={parte}
                                    asignaciones={asigSem}
                                    personas={personas}
                                    historial={histSem}
                                    mes={activeSemana.mes}
                                    fechaSemana={activeSemana.fecha_inicio}
                                    semanaAsignados={semanaAsignados}
                                    onAsignar={onAsignar}
                                    onQuitar={onQuitar}
                                    onIntercambiar={onIntercambiar}
                                    onConfirmar={onConfirmar}
                                    clavePresidente={clavePresidente}
                                    modoLectura={modoLectura}
                                    evento={evento}
                                    horaCalculada={mapaHoras[parte.id]}
                                    highlightQuery={busquedaParticipante}
                                  />
                                ))}
                              </div>
                            )
                          })

                          if (renderedSections === 0) {
                            return (
                              <div className="p-6 rounded-xl bg-surface-alt/40 border border-border text-center text-xs text-text3 space-y-2">
                                <p>
                                  No hay partes pendientes en esta vista con los filtros actuales.
                                </p>
                                <Button
                                  variant="outline"
                                  size="xs"
                                  onClick={() => {
                                    setSeccionFiltro('ALL')
                                    setSoloPendientes(false)
                                  }}
                                >
                                  Ver todas las partes de la semana
                                </Button>
                              </div>
                            )
                          }
                          return blocks
                        })()}
                      </>
                    )}

                    {/* Acciones al pie de la semana */}
                    {!modoLectura && (
                      <div className="flex flex-wrap items-center justify-between pt-3 border-t border-border/80 gap-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {tieneAsignacionesPrevias && onLimpiarAsignaciones && !cancelaEntreSemana && (
                            <Button
                              variant="ghost"
                              size="xs"
                              icon={Eraser}
                              onClick={() => onLimpiarAsignaciones(activeSemana.id)}
                              className="text-text3 hover:text-danger"
                            >
                              Limpiar semana
                            </Button>
                          )}
                          {onCambiarEstadoRevision &&
                            !mostrarBannerRevision &&
                            !cancelaEntreSemana && (
                              <Button
                                variant="ghost"
                                size="xs"
                                icon={MessageSquareText}
                                onClick={openNotaEditor}
                                className="text-text3 hover:text-text1"
                              >
                                Nota de revisión
                              </Button>
                            )}
                          <Button
                            variant="dangerGhost"
                            size="xs"
                            icon={Trash2}
                            onClick={() => onEliminarSemana?.(activeSemana.id)}
                          >
                            Eliminar semana
                          </Button>
                        </div>

                        {!cancelaEntreSemana && (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {confirmadas < totalPartes && totalPartes > 0 && (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={Sparkles}
                                onClick={() => onSugerirSemana?.(activeSemana.id)}
                              >
                                {todasSugeridas || todasAsignadas
                                  ? 'Regenerar sugerencias'
                                  : 'Completar con sugerencias'}
                              </Button>
                            )}
                            {mostrarBotonRevisar && (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={CheckCircle2}
                                onClick={() => onRevisarSemana?.(activeSemana)}
                              >
                                Revisar y aprobar
                              </Button>
                            )}
                            <Button
                              variant={
                                hayReconfirmaciones
                                  ? 'danger'
                                  : pct === 100
                                    ? 'secondary'
                                    : 'accent'
                              }
                              size="sm"
                              icon={hayReconfirmaciones ? RotateCcw : CheckCheck}
                              onClick={() =>
                                onConfirmarTodo(activeSemana.id, partesSem, asigSem)
                              }
                            >
                              {hayReconfirmaciones
                                ? 'Actualizar confirmaciones pendientes'
                                : pct === 100 && totalPartes > 0
                                  ? 'Toda la semana confirmada'
                                  : 'Confirmar toda la semana'}
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })()
          )}
        </div>
      </div>
    </div>
  )
}
