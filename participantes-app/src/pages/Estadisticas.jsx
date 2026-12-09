import { useState, useCallback, useMemo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  LineChart,
  Line,
} from 'recharts'
import {
  Users,
  FileText,
  Flame,
  BarChart3,
  TrendingUp,
  AlertTriangle,
  Check,
  Calendar,
  RotateCcw,
  Info,
  PieChart as PieIcon,
  LineChart as LineIcon,
  ArrowRight,
} from 'lucide-react'
import { MESES, getHoyLocalIso } from '../lib/fechas'
import { normalizarTipo } from '../lib/asignacionesSugeridas'
import { TIPO_LABEL, initials } from '../components/matriz/matrizUtils'
import { usePersonasQuery, useParticipacionesQuery } from '../core/queries/useAppQueries'
import { invalidateAppQueries, QUERY_KEYS } from '../core/queryClient'
import { SkeletonList } from '../components/Skeleton'

import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Select } from '../components/ui/Select'
import { EmptyState } from '../components/ui/EmptyState'

// ── Custom Tooltips Recharts ──────────────────────────────────
function TipoTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { tipo, count, label } = payload[0].payload

  return (
    <div className="bg-surface border border-border rounded-xl shadow-xl p-3 text-xs space-y-1">
      <div className="flex items-center gap-2">
        <span className="font-mono font-semibold text-text1">{tipo}</span>
        <span className="text-text3 text-[11px]">({label})</span>
      </div>
      <div className="font-mono text-accent font-medium">
        {count} {count === 1 ? 'participación' : 'participaciones'}
      </div>
    </div>
  )
}

function MesTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const { count, personas } = payload[0].payload

  return (
    <div className="bg-surface border border-border rounded-xl shadow-xl p-3 text-xs space-y-1">
      <div className="font-semibold text-text1">{label}</div>
      <div className="font-mono text-accent font-medium">
        {count} {count === 1 ? 'participación' : 'participaciones'}
      </div>
      <div className="text-text3 text-[11px]">{personas} participantes distintos</div>
    </div>
  )
}

function PieTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { name, count, percent, color } = payload[0].payload

  return (
    <div className="bg-surface border border-border rounded-xl shadow-xl p-3 text-xs space-y-1">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
        <span className="font-semibold text-text1">{name}</span>
      </div>
      <div className="font-mono text-accent font-medium">
        {count} {count === 1 ? 'participación' : 'participaciones'} ({percent.toFixed(1)}%)
      </div>
    </div>
  )
}

function LineTimelineTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-surface border border-border rounded-xl shadow-xl p-3 text-xs space-y-2 min-w-[170px]">
      <div className="font-semibold text-text1 pb-1 border-b border-border">
        {label}
      </div>
      <div className="space-y-1.5">
        {payload.map(p => (
          <div key={p.name} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
              <span className="text-text2 text-[11px]">{p.name}:</span>
            </div>
            <span className="font-mono font-semibold text-text1">{p.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Tarjeta Contenedora de Estadísticas ───────────────────────
function StatCard({ title, icon: Icon, badge, children }) {
  return (
    <div className="bg-surface border border-border rounded-2xl p-5 flex flex-col shadow-2xs">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-border/80">
        <div className="flex items-center gap-2">
          {Icon && <Icon className="w-4 h-4 text-text3" />}
          <h3 className="font-display text-base font-medium text-text1 tracking-tight">{title}</h3>
        </div>
        {badge && (
          <Badge variant="neutral" size="xs">
            {badge}
          </Badge>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  )
}

// ── Barra de Progreso Personalizada ───────────────────────────
function CustomBar({ label, value, max, onClick }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  const Tag = onClick ? 'button' : 'div'

  return (
    <Tag
      {...(onClick ? { type: 'button', onClick } : {})}
      className={`w-full text-left flex items-center gap-3 py-2 px-2 rounded-lg border-b border-border/60 last:border-0 transition-colors ${
        onClick
          ? 'cursor-pointer hover:bg-surface-alt/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 group'
          : ''
      }`}
      title={onClick ? `Clic para ver historial de ${label}` : undefined}
    >
      <div
        className="w-36 shrink-0 truncate text-xs font-medium text-text1 group-hover:text-accent transition-colors"
        title={label}
      >
        {label}
      </div>
      <div className="flex-1 bg-surface-alt rounded-full h-2 overflow-hidden">
        <div
          className="h-2 rounded-full bg-accent transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-xs font-semibold text-text2 w-8 text-right shrink-0">
        {value}
      </span>
      {onClick && (
        <ArrowRight className="w-3 h-3 text-text3 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
      )}
    </Tag>
  )
}

function getMesRegistro(r) {
  if (r?.mes) return r.mes
  if (!r?.fecha) return ''
  const idx = parseInt(String(r.fecha).split('-')[1] || 0, 10) - 1
  return MESES[idx] || ''
}

// ── Componente Principal ──────────────────────────────────────
export default function Estadisticas({ onNavigate }) {
  const currentYearStr = useMemo(() => String(new Date().getFullYear()), [])
  const [filterLista, setFilterLista] = useState('')
  const [filterRango, setFilterRango] = useState('anio') // 'anio' | '3m' | '6m' | 'mes'
  const [filterAnio, setFilterAnio] = useState(currentYearStr)
  const [filterMes, setFilterMes] = useState('')

  const {
    data: personas = [],
    isLoading: loadingP,
    error: errP,
    refetch: refetchP,
  } = usePersonasQuery()

  const {
    data: participaciones = [],
    isLoading: loadingR,
    error: errR,
    refetch: refetchR,
  } = useParticipacionesQuery()

  const loading = loadingP || loadingR
  const fetchError = errP?.message || errR?.message || null

  const handleRefresh = useCallback(() => {
    invalidateAppQueries([QUERY_KEYS.personas, QUERY_KEYS.participaciones])
    refetchP()
    refetchR()
  }, [refetchP, refetchR])

  // Años disponibles dinámicos a partir del historial + año actual
  const availableYears = useMemo(() => {
    const years = new Set([currentYearStr])
    participaciones.forEach(r => {
      const y = r.fecha?.slice(0, 4)
      if (y && /^\d{4}$/.test(y)) years.add(y)
    })
    return Array.from(years).sort((a, b) => b.localeCompare(a))
  }, [participaciones, currentYearStr])

  // Fechas de corte locales para rangos temporales relativos
  const { hoyStr, cutoff3m, cutoff6m } = useMemo(() => {
    const now = new Date()
    const d3 = new Date(now)
    d3.setMonth(d3.getMonth() - 3)
    const d6 = new Date(now)
    d6.setMonth(d6.getMonth() - 6)

    return {
      hoyStr: getHoyLocalIso(now),
      cutoff3m: getHoyLocalIso(d3),
      cutoff6m: getHoyLocalIso(d6),
    }
  }, [])

  // Aplicar filtros
  const regs = participaciones.filter(r => {
    if (filterLista && r.lista !== filterLista) return false
    if (filterRango === 'mes') {
      if (!r.fecha || !r.fecha.startsWith(filterAnio)) return false
      if (filterMes && getMesRegistro(r) !== filterMes) return false
    } else if (filterRango === '3m') {
      if (!r.fecha || r.fecha < cutoff3m || r.fecha > hoyStr) return false
    } else if (filterRango === '6m') {
      if (!r.fecha || r.fecha < cutoff6m || r.fecha > hoyStr) return false
    } else if (filterRango === 'anio') {
      if (!r.fecha || !r.fecha.startsWith(filterAnio)) return false
    }
    return true
  })

  const hasFilters = Boolean(
    filterLista || filterRango !== 'anio' || filterMes || filterAnio !== currentYearStr
  )

  const handleResetFilters = useCallback(() => {
    setFilterLista('')
    setFilterRango('anio')
    setFilterMes('')
    setFilterAnio(currentYearStr)
  }, [currentYearStr])

  const psFiltradas = personas.filter(p => {
    if (filterLista && p.lista !== filterLista) return false
    return true
  })

  // Cálculos estadísticos
  const totalRegs = regs.length
  const totalActivos = psFiltradas.filter(p => p.activo).length
  const totalInact = psFiltradas.filter(p => !p.activo).length
  const pesoTotal = regs.reduce((acc, r) => acc + (r.peso ?? 1), 0)
  const promedioPorActivo =
    totalActivos > 0 ? (totalRegs / totalActivos).toFixed(1) : '0'

  // Por tipo (normalizando códigos canónicos DSC/OC)
  const porTipo = {}
  regs.forEach(r => {
    const tipoCanon = normalizarTipo(r.tipo) || r.tipo
    porTipo[tipoCanon] = (porTipo[tipoCanon] || 0) + 1
  })
  const dataTipo = Object.entries(porTipo)
    .sort((a, b) => b[1] - a[1])
    .map(([tipo, count]) => ({
      tipo,
      count,
      label: TIPO_LABEL[tipo] || tipo,
    }))

  // Por mes
  const porMes = {}
  regs.forEach(r => {
    const m = getMesRegistro(r)
    if (m) porMes[m] = (porMes[m] || 0) + 1
  })

  // Por persona (Top 10)
  const porPersona = {}
  regs.forEach(r => {
    if (!r.clave) return
    if (!porPersona[r.clave]) {
      porPersona[r.clave] = {
        clave: r.clave,
        nombre: r.nombre,
        count: 0,
      }
    }
    porPersona[r.clave].count++
  })
  const topPersonas = Object.values(porPersona)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
  const maxPersona = topPersonas[0]?.count || 1

  // Personas sin participaciones
  const conRegs = new Set(regs.map(r => r.clave))
  const sinRegs = psFiltradas.filter(p => p.activo && !conRegs.has(p.clave))

  // Personas con poca actividad (1-2 participaciones)
  const regCountByClave = {}
  regs.forEach(r => {
    if (r.clave) regCountByClave[r.clave] = (regCountByClave[r.clave] || 0) + 1
  })
  const pocaActividad = psFiltradas
    .filter(p => p.activo && regCountByClave[p.clave] >= 1 && regCountByClave[p.clave] <= 2)
    .map(p => ({ ...p, count: regCountByClave[p.clave] }))
    .sort((a, b) => a.count - b.count || a.nombre.localeCompare(b.nombre))

  // Meses sin actividad
  const mesesConActividad = new Set(regs.map(getMesRegistro).filter(Boolean))
  const mesesSinActividad = MESES.filter(m => !mesesConActividad.has(m))

  // Personas por mes
  const personasPorMes = {}
  regs.forEach(r => {
    const m = getMesRegistro(r)
    if (!m) return
    if (!personasPorMes[m]) personasPorMes[m] = new Set()
    personasPorMes[m].add(r.clave)
  })

  const dataMes = MESES.filter(m => porMes[m]).map(mes => ({
    mes,
    mesAbr: mes.slice(0, 3),
    count: porMes[mes] || 0,
    personas: personasPorMes[mes]?.size || 0,
  }))

  // ── Distribución Mat vs Anc/SM (PieChart) ──
  const totalMat = regs.filter(r => r.lista === 'Mat').length
  const totalAncSM = regs.filter(r => r.lista === 'Anc/SM').length
  const totalMatAnc = totalMat + totalAncSM
  const dataPie = [
    {
      name: 'Matriculados',
      key: 'Mat',
      count: totalMat,
      percent: totalMatAnc > 0 ? (totalMat / totalMatAnc) * 100 : 0,
      color: 'var(--color-accent)',
    },
    {
      name: 'Ancianos / SM',
      key: 'Anc/SM',
      count: totalAncSM,
      percent: totalMatAnc > 0 ? (totalAncSM / totalMatAnc) * 100 : 0,
      color: 'var(--color-blue)',
    },
  ].filter(d => d.count > 0)

  // ── Timeline por Mes y Tipo (LineChart) ──
  const personaMap = new Map(personas.map(p => [p.clave, p]))
  const dataTimeline = MESES.map(mes => {
    const regsDelMes = regs.filter(r => getMesRegistro(r) === mes)
    let matCount = 0
    let ancCount = 0
    let smCount = 0
    let ncCount = 0

    regsDelMes.forEach(r => {
      if (normalizarTipo(r.tipo) === 'NC') {
        ncCount++
      } else if (r.lista === 'Mat') {
        matCount++
      } else {
        const p = personaMap.get(r.clave)
        if (p?.estatus === 'Anciano') {
          ancCount++
        } else if (p?.estatus === 'Siervo Ministerial') {
          smCount++
        } else if (r.tipo === 'P' || r.tipo === 'VC') {
          ancCount++
        } else {
          ancCount++
        }
      }
    })

    return {
      mes,
      mesAbr: mes.slice(0, 3),
      Mat: matCount,
      Anc: ancCount,
      SM: smCount,
      NC: ncCount,
      Total: matCount + ancCount + smCount + ncCount,
    }
  })

  if (fetchError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 bg-surface border border-border rounded-2xl max-w-lg mx-auto text-center space-y-4">
        <h3 className="text-base font-semibold text-text1">Error de carga</h3>
        <p className="text-xs text-text3 font-mono">{fetchError}</p>
        <Button variant="outline" size="sm" icon={RotateCcw} onClick={handleRefresh}>
          Reintentar
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* ── HEADER Y FILTROS ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-text1">
              Estadísticas
            </h1>
            <Badge variant="neutral" size="sm">
              {totalRegs} registros computados
            </Badge>
          </div>
          <p className="text-xs text-text2 mt-0.5">
            Balance anual de participaciones, métricas de actividad y distribución mensual.
          </p>
        </div>

        {/* Filtros de la Barra */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Segmented Rango Temporal */}
          <div className="flex items-center p-0.5 rounded-lg bg-surface-alt border border-border text-xs overflow-x-auto max-w-full">
            {[
              { id: 'anio', label: 'Año completo' },
              { id: '3m', label: 'Últimos 3 meses' },
              { id: '6m', label: 'Últimos 6 meses' },
              { id: 'mes', label: 'Por mes' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterRango(tab.id)
                  if (tab.id !== 'mes') setFilterMes('')
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap border ${
                  filterRango === tab.id
                    ? 'bg-surface text-text1 shadow-2xs border-border'
                    : 'border-transparent text-text3 hover:text-text1'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Selector Año (cuando filterRango === 'anio' | 'mes') */}
          {(filterRango === 'anio' || filterRango === 'mes') && (
            <div className="w-24 shrink-0">
              <Select
                value={filterAnio}
                onChange={e => setFilterAnio(e.target.value)}
                size="sm"
                aria-label="Seleccionar año"
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {/* Selector Mes (cuando filterRango === 'mes') */}
          {filterRango === 'mes' && (
            <div className="w-36 shrink-0">
              <Select
                value={filterMes}
                onChange={e => setFilterMes(e.target.value)}
                size="sm"
                aria-label="Seleccionar mes"
              >
                <option value="">Todos los meses</option>
                {MESES.map(m => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {/* Segmented Lista */}
          <div className="flex items-center p-0.5 rounded-lg bg-surface-alt border border-border text-xs overflow-x-auto max-w-full">
            {[
              { id: '', label: 'Todas' },
              { id: 'Mat', label: 'Matriculados' },
              { id: 'Anc/SM', label: 'Ancianos / SM' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterLista(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap border ${
                  filterLista === tab.id
                    ? 'bg-surface text-text1 shadow-2xs border-border'
                    : 'border-transparent text-text3 hover:text-text1'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasFilters && (
            <Button
              variant="ghost"
              size="iconSm"
              onClick={handleResetFilters}
              title="Restablecer filtros"
              aria-label="Restablecer filtros"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {loading && participaciones.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl p-6 shadow-2xs">
          <SkeletonList rows={6} cols={4} />
        </div>
      ) : totalRegs === 0 ? (
        <div className="bg-surface border border-border rounded-2xl p-8 shadow-2xs">
          <EmptyState
            icon={BarChart3}
            title="Sin estadísticas para este periodo"
            description="No se encontraron participaciones registradas con los filtros seleccionados."
            action={
              hasFilters ? {
                label: 'Restablecer filtros',
                onClick: handleResetFilters,
                icon: RotateCcw,
              } : undefined
            }
          />
        </div>
      ) : (
        <>
          {/* ── COBERTURA RADIAL + KPIs PRINCIPALES ── */}
          {(() => {
            const activosConPart = Math.max(0, totalActivos - sinRegs.length)
            const coberturaPct = totalActivos > 0 ? Math.round((activosConPart / totalActivos) * 100) : 0
            const radius = 28
            const circumference = 2 * Math.PI * radius
            const dashOffset = circumference - (coberturaPct / 100) * circumference
            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Donut Gauge de Cobertura Activa */}
                <div className="lg:col-span-4 p-5 rounded-2xl border border-accent-muted-border bg-warm-green-gradient shadow-2xs flex items-center gap-4">
                  <div className="relative w-20 h-20 shrink-0">
                    <svg className="w-20 h-20 -rotate-90" viewBox="0 0 68 68" aria-label={`Cobertura ${coberturaPct}%`}>
                      <circle
                        cx="34"
                        cy="34"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="6"
                        className="text-border/70"
                      />
                      <circle
                        cx="34"
                        cy="34"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                        className="text-accent transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="font-display text-base font-medium text-text1">
                        {coberturaPct}%
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-accent-muted">
                      Cobertura de rotación
                    </span>
                    <div className="font-display text-xl font-medium text-text1">
                      {activosConPart} / {totalActivos} activos
                    </div>
                    <p className="text-[11px] text-text2 leading-snug">
                      {sinRegs.length === 0
                        ? 'Todos los participantes activos han participado en este rango.'
                        : `${sinRegs.length} ${sinRegs.length === 1 ? 'participante sigue' : 'participantes siguen'} sin participación en este rango.`}
                    </p>
                  </div>
                </div>

                {/* 4 KPI Cards */}
                <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="p-4 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col justify-between space-y-1">
                    <div className="flex items-center justify-between text-text3">
                      <span className="text-xs font-medium">Personas activas</span>
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="font-display text-2xl font-medium text-text1 tracking-tight">
                      {totalActivos}
                    </div>
                    <span className="text-[11px] text-text3 block">
                      {totalInact} inactivas
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col justify-between space-y-1">
                    <div className="flex items-center justify-between text-text3">
                      <span className="text-xs font-medium">Participaciones</span>
                      <FileText className="w-4 h-4 text-accent" />
                    </div>
                    <div className="font-display text-2xl font-medium text-accent tracking-tight">
                      {totalRegs}
                    </div>
                    <span className="text-[11px] text-text3 block">
                      Total en rango
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col justify-between space-y-1">
                    <div className="flex items-center justify-between text-text3">
                      <span className="text-xs font-medium">Peso acumulado</span>
                      <Flame className="w-4 h-4 text-amber" />
                    </div>
                    <div className="font-display text-2xl font-medium text-text1 tracking-tight">
                      {pesoTotal}
                    </div>
                    <span className="text-[11px] text-text3 block">
                      Esfuerzo relativo
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col justify-between space-y-1">
                    <div className="flex items-center justify-between text-text3">
                      <span className="text-xs font-medium">Promedio</span>
                      <TrendingUp className="w-4 h-4 text-blue" />
                    </div>
                    <div className="font-display text-2xl font-medium text-text1 tracking-tight">
                      {promedioPorActivo}
                    </div>
                    <span className="text-[11px] text-text3 block">
                      Por persona activa
                    </span>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* ── CUADRÍCULA DE GRÁFICOS Y ANÁLISIS ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Gráfico: Por Tipo */}
            <StatCard
              title="Participaciones por tipo de asignación"
              icon={BarChart3}
              badge={`${dataTipo.length} tipos`}
            >
              {dataTipo.length === 0 ? (
                <div className="py-12 text-center text-xs text-text3">Sin datos</div>
              ) : (
                <div className="pt-2">
                  <ResponsiveContainer width="100%" height={Math.max(220, dataTipo.length * 32 + 20)}>
                    <BarChart
                      data={dataTipo}
                      layout="vertical"
                      margin={{ top: 0, right: 24, left: 4, bottom: 0 }}
                    >
                      <XAxis type="number" hide />
                      <YAxis
                        type="category"
                        dataKey="tipo"
                        width={52}
                        tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'var(--color-text3)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<TipoTooltip />} cursor={{ fill: 'var(--color-accent-bg)' }} />
                      <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={18}>
                        {dataTipo.map(({ tipo }) => (
                          <Cell key={tipo} fill="var(--color-accent)" fillOpacity={0.85} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </StatCard>

            {/* Gráfico: Por Mes */}
            <StatCard
              title="Participaciones por mes"
              icon={Calendar}
              badge={`${dataMes.length} meses activos`}
            >
              {dataMes.length === 0 ? (
                <div className="py-12 text-center text-xs text-text3">Sin datos</div>
              ) : (
                <div className="pt-2">
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={dataMes} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                      <XAxis
                        dataKey="mesAbr"
                        tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'var(--color-text3)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fontFamily: 'monospace', fill: 'var(--color-text3)' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip content={<MesTooltip />} cursor={{ fill: 'var(--color-accent-bg)' }} />
                      <Bar
                        dataKey="count"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                        fill="var(--color-accent)"
                        fillOpacity={0.85}
                      />
                    </BarChart>
                  </ResponsiveContainer>

                  {mesesSinActividad.length > 0 && filterRango === 'anio' && (
                    <div className="mt-4 pt-3 border-t border-border flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-mono text-[10px] text-text3 uppercase tracking-wider">
                        Sin actividad:
                      </span>
                      {mesesSinActividad.map(m => (
                        <span
                          key={m}
                          className="font-mono text-[10px] bg-danger-bg text-danger px-2 py-0.5 rounded border border-danger/25"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </StatCard>

            {/* Gráfico 3: Distribución Mat vs Anc/SM */}
            <StatCard
              title="Distribución Matriculados vs Ancianos / SM"
              icon={PieIcon}
              badge={`${dataPie.length} grupos`}
            >
              {dataPie.length === 0 ? (
                <div className="py-12 text-center text-xs text-text3">Sin datos</div>
              ) : (
                <div className="flex flex-col items-center justify-center pt-2">
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart>
                      <Tooltip content={<PieTooltip />} />
                      <Pie
                        data={dataPie}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={4}
                        stroke="none"
                      >
                        {dataPie.map(entry => (
                          <Cell key={entry.key} fill={entry.color} fillOpacity={0.9} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Leyenda personalizada con badges y porcentajes */}
                  <div className="flex items-center justify-center gap-6 mt-1 flex-wrap text-xs">
                    {dataPie.map(entry => (
                      <div key={entry.key} className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                        <span className="text-text2 text-xs font-medium">{entry.name}:</span>
                        <span className="font-mono font-semibold text-text1">
                          {entry.count} ({entry.percent.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </StatCard>

            {/* Gráfico 4: Evolución Temporal por Mes */}
            <StatCard
              title="Evolución mensual por tipo"
              icon={LineIcon}
              badge="Timeline anual"
            >
              {regs.length === 0 ? (
                <div className="py-12 text-center text-xs text-text3">Sin datos</div>
              ) : (
                <div className="pt-2">
                  <ResponsiveContainer width="100%" height={210}>
                    <LineChart
                      data={dataTimeline}
                      margin={{ top: 10, right: 16, left: -20, bottom: 0 }}
                    >
                      <XAxis
                        dataKey="mesAbr"
                        tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'var(--color-text3)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fontFamily: 'monospace', fill: 'var(--color-text3)' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        content={<LineTimelineTooltip />}
                        cursor={{ stroke: 'var(--color-border2)', strokeWidth: 1 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="Mat"
                        name="Matriculados"
                        stroke="var(--color-accent)"
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: 'var(--color-accent)' }}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="Anc"
                        name="Ancianos"
                        stroke="var(--color-blue)"
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: 'var(--color-blue)' }}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="SM"
                        name="Siervos Min."
                        stroke="var(--color-purple)"
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: 'var(--color-purple)' }}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="NC"
                        name="Nec. Congr."
                        stroke="var(--color-danger)"
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: 'var(--color-danger)' }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>

                  {/* Leyenda con badges de color */}
                  <div className="flex items-center justify-center gap-4 mt-2 pt-2 border-t border-border flex-wrap text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--color-accent)' }} />
                      <span className="text-text2">Matriculados</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--color-blue)' }} />
                      <span className="text-text2">Ancianos</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--color-purple)' }} />
                      <span className="text-text2">Siervos Min.</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--color-danger)' }} />
                      <span className="text-text2">Nec. Congr.</span>
                    </div>
                  </div>
                </div>
              )}
            </StatCard>

            {/* Top 10 Participantes */}
            <StatCard title="Participantes más activos (Top 10)" icon={Flame}>
              {topPersonas.length === 0 ? (
                <div className="py-12 text-center text-xs text-text3">Sin datos</div>
              ) : (
                <div className="space-y-1">
                  {topPersonas.map(p => (
                    <CustomBar
                      key={p.clave}
                      label={p.nombre}
                      value={p.count}
                      max={maxPersona}
                      onClick={() =>
                        onNavigate?.('personas', {
                          personaClave: p.clave,
                          personaTab: 'historial',
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </StatCard>

            {/* Personas sin asignaciones / Poca actividad */}
            <div className="space-y-5">
              {/* Sin participaciones */}
              <StatCard
                title="Personas activas sin participaciones"
                icon={AlertTriangle}
                badge={sinRegs.length ? `${sinRegs.length} pendientes` : 'Al día'}
              >
                {sinRegs.length === 0 ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-accent text-xs font-medium">
                    <Check className="w-4 h-4" />
                    <span>Todas las personas activas tienen al menos una participación</span>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {sinRegs.map(p => (
                      <button
                        type="button"
                        key={p.clave}
                        onClick={() =>
                          onNavigate?.('personas', {
                            personaClave: p.clave,
                            personaTab: 'perfil',
                          })
                        }
                        className="w-full text-left p-2 rounded-lg bg-surface-alt/60 border border-border flex items-center justify-between text-xs hover:bg-surface-alt hover:border-border2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer transition-all duration-150 group"
                        title="Clic para ver detalles en Participantes"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 border ${
                              p.sexo === 'F'
                                ? 'bg-purple-500/10 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40'
                                : 'bg-blue-500/10 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40'
                            }`}
                          >
                            {initials(p.nombre)}
                          </div>
                          <span className="font-mono text-text3 text-[11px] group-hover:text-text2">
                            {p.clave}
                          </span>
                          <span className="font-medium text-text1 truncate group-hover:text-accent transition-colors">
                            {p.nombre}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="neutral" size="xs">
                            {p.lista}
                          </Badge>
                          <ArrowRight className="w-3.5 h-3.5 text-text3 group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </StatCard>

              {/* Poca actividad */}
              <StatCard
                title="Personas con baja actividad (1–2 partes)"
                icon={Info}
                badge={pocaActividad.length ? `${pocaActividad.length} personas` : 'Ninguna'}
              >
                {pocaActividad.length === 0 ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-accent text-xs font-medium">
                    <Check className="w-4 h-4" />
                    <span>No hay participantes con baja actividad en este periodo</span>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {pocaActividad.map(p => (
                      <button
                        type="button"
                        key={p.clave}
                        onClick={() =>
                          onNavigate?.('personas', {
                            personaClave: p.clave,
                            personaTab: 'historial',
                          })
                        }
                        className="w-full text-left p-2 rounded-lg bg-surface-alt/60 border border-border flex items-center justify-between text-xs hover:bg-surface-alt hover:border-border2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer transition-all duration-150 group"
                        title="Clic para ver historial en Participantes"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 border ${
                              p.sexo === 'F'
                                ? 'bg-purple-500/10 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40'
                                : 'bg-blue-500/10 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40'
                            }`}
                          >
                            {initials(p.nombre)}
                          </div>
                          <span className="font-mono text-text3 text-[11px] group-hover:text-text2">
                            {p.clave}
                          </span>
                          <span className="font-medium text-text1 truncate group-hover:text-accent transition-colors">
                            {p.nombre}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="warning" size="xs">
                            {p.count} part.
                          </Badge>
                          <ArrowRight className="w-3.5 h-3.5 text-text3 group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </StatCard>
            </div>
          </div>

          {/* ── TABLA RESUMEN MENSUAL DETALLADO ── */}
          {!filterMes && (
            <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-semibold text-text1 tracking-tight">
                  Resumen mensual consolidado
                </h3>
                <span className="font-mono text-xs text-text3">
                  {filterRango === 'anio' ? `Año ${filterAnio}` : 'Distribución del periodo'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-max">
                  <thead className="bg-surface-alt/95 border-b border-border text-text2 select-none">
                    <tr>
                      <th className="px-4 py-3 font-mono text-[10px] uppercase tracking-wider">
                        Mes
                      </th>
                      <th className="px-3 py-3 font-mono text-[10px] uppercase tracking-wider text-center">
                        Total Registros
                      </th>
                      <th className="px-3 py-3 font-mono text-[10px] uppercase tracking-wider text-center">
                        Personas Distintas
                      </th>
                      <th className="px-3 py-3 font-mono text-[10px] uppercase tracking-wider text-center">
                        Matriculados
                      </th>
                      <th className="px-3 py-3 font-mono text-[10px] uppercase tracking-wider text-center">
                        Ancianos y SM
                      </th>
                      <th className="px-4 py-3 font-mono text-[10px] uppercase tracking-wider text-center">
                        Peso Acumulado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {MESES.map(mes => {
                      const rMes = regs.filter(r => getMesRegistro(r) === mes)
                      if (rMes.length === 0) return null
                      const pesoMes = rMes.reduce((a, r) => a + (r.peso ?? 1), 0)
                      const matMes = rMes.filter(r => r.lista === 'Mat').length
                      const ancMes = rMes.filter(r => r.lista === 'Anc/SM').length

                      return (
                        <tr
                          key={mes}
                          className="hover:bg-surface-alt/55 transition-colors"
                        >
                          <td className="px-4 py-3 font-medium text-text1">{mes}</td>
                          <td className="px-3 py-3 text-center font-mono text-text2">
                            {rMes.length}
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-text2">
                            {personasPorMes[mes]?.size || 0}
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-text2">
                            {matMes}
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-text2">
                            {ancMes}
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-semibold text-accent">
                            {pesoMes}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}