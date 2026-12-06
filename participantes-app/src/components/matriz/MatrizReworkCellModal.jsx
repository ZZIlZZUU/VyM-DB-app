import { useMemo } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  User,
  Calendar as CalendarIcon,
  Clock,
  FileText,
} from 'lucide-react'
import { formatFechaLegible, MESES } from '../../lib/fechas'
import {
  MES_CODE_REWORK,
  filtrarRegistrosPorAnio,
  getInitials,
  getTipoMeta,
} from '../../lib/matrizReworkUtils'
import { Dialog } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'

export function MatrizReworkCellModal({
  open,
  onClose,
  persona,
  mesIdx,
  anio,
  onChangeMesIdx,
  registros,
  totalAnual,
  tiposDist = [],
  ultimaInfo,
  eventos = [],
  onNavigate,
}) {
  const mesNombre = MESES[mesIdx] || MESES[0]
  const effectiveYear =
    anio && anio !== 'ALL' ? String(anio) : String(new Date().getFullYear())

  const recsDelMes = useMemo(() => {
    if (!persona) return []
    const porAnio = filtrarRegistrosPorAnio(registros, anio)
    return porAnio
      .filter(r => r.clave === persona.clave && r.mes === mesNombre)
      .sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')))
  }, [persona, registros, anio, mesNombre])

  const eventosDelMes = useMemo(() => {
    if (!Array.isArray(eventos) || eventos.length === 0) return []
    const prefix = `${effectiveYear}-${MES_CODE_REWORK[mesIdx]}-`
    return eventos.filter(e => {
      if (!e) return false
      const f1 = String(e.fecha_efectiva || '').slice(0, 10)
      const f2 = String(e.fecha_original || '').slice(0, 10)
      return f1.startsWith(prefix) || f2.startsWith(prefix)
    })
  }, [eventos, effectiveYear, mesIdx])

  if (!persona) return null

  const isFemenino = persona.sexo === 'F'

  function handleIrAPrograma() {
    onClose?.()
    onNavigate?.('programa')
  }

  function handleVerPerfil() {
    onClose?.()
    onNavigate?.('personas', { personaClave: persona.clave })
  }

  return (
    <Dialog
      isOpen={Boolean(open)}
      onClose={onClose}
      title={`${persona.nombre} — ${mesNombre}`}
      description={`Historial de asignaciones registradas en ${mesNombre} ${
        anio === 'ALL' ? '(todos los años)' : effectiveYear
      }.`}
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-2 w-full flex-wrap">
          <Button variant="ghost" size="sm" icon={User} onClick={handleVerPerfil}>
            Ver perfil
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cerrar
            </Button>
            <Button
              variant="accent"
              size="sm"
              iconRight={ArrowRight}
              onClick={handleIrAPrograma}
            >
              Ver en Programa
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Navegación rápida de mes */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-surface-alt/70 border border-border">
          <button
            type="button"
            onClick={() => onChangeMesIdx?.(Math.max(0, mesIdx - 1))}
            disabled={mesIdx <= 0}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-text2 hover:text-text1 hover:bg-surface transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{mesIdx > 0 ? MESES[mesIdx - 1] : 'Inicio'}</span>
          </button>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-text1">{mesNombre}</span>
            <span className="font-mono text-[11px] text-text3">
              {anio === 'ALL' ? 'Histórico' : effectiveYear}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onChangeMesIdx?.(Math.min(11, mesIdx + 1))}
            disabled={mesIdx >= 11}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-text2 hover:text-text1 hover:bg-surface transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            aria-label="Mes siguiente"
          >
            <span>{mesIdx < 11 ? MESES[mesIdx + 1] : 'Fin'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Tarjeta resumen del participante */}
        <div className="p-3.5 rounded-xl bg-surface-alt/40 border border-border space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border ${
                  isFemenino
                    ? 'bg-purple-500/10 text-purple-700 border-purple-500/25 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40'
                    : 'bg-blue-500/10 text-blue-700 border-blue-500/25 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40'
                }`}
              >
                {getInitials(persona.nombre)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-text1 truncate">{persona.nombre}</div>
                <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[11px] text-text3">
                  <span className="font-mono px-1.5 py-0.2 rounded bg-surface border border-border">
                    {persona.clave}
                  </span>
                  <span>{persona.estatus}</span>
                  <Badge variant="neutral" size="xs">
                    {persona.lista}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="text-lg font-display font-medium text-text1 leading-none">
                {totalAnual}
              </div>
              <div className="text-[10px] font-mono text-text3 mt-1">
                {anio === 'ALL' ? 'en total' : `en ${effectiveYear}`}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/70 flex-wrap">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-text3">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Última vez:</span>
              <span
                className={
                  ultimaInfo?.alertaRezago
                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                    : 'text-text1 font-medium'
                }
              >
                {ultimaInfo?.textoUltimaVez || 'Sin registro'}
              </span>
            </div>

            {totalAnual > 0 && tiposDist.length > 0 && (
              <div className="flex items-center gap-2">
                <div
                  className="w-24 h-1.5 rounded-full overflow-hidden flex bg-border/60"
                  title={tiposDist.map(d => `${d.code}: ${d.count}`).join(' · ')}
                >
                  {tiposDist.map(d => (
                    <span
                      key={d.code}
                      className={`h-full ${d.barClass}`}
                      style={{ width: `${(d.count / totalAnual) * 100}%` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Eventos especiales del mes (contexto) */}
        {eventosDelMes.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Eventos registrados en {mesNombre}</span>
            </div>
            <ul className="space-y-0.5 pl-5 text-[11px] text-amber-900/90 dark:text-amber-200/90 list-disc">
              {eventosDelMes.map(ev => (
                <li key={ev.id}>
                  <span className="font-medium">{ev.titulo_evento}</span>
                  {(ev.fecha_efectiva || ev.fecha_original) && (
                    <span className="opacity-80 ml-1">
                      ({formatFechaLegible(ev.fecha_efectiva || ev.fecha_original)})
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Listado de asignaciones del mes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text3">
              Asignaciones en {mesNombre} ({recsDelMes.length})
            </span>
          </div>

          {recsDelMes.length === 0 ? (
            <div className="py-8 px-4 rounded-xl border border-dashed border-border bg-surface-alt/25 text-center space-y-1">
              <p className="text-xs font-medium text-text2">
                Sin participaciones en {mesNombre}
              </p>
              <p className="text-[11px] text-text3">
                Las asignaciones se gestionan desde Programa Semanal o Historial de Asignaciones.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {recsDelMes.map(r => {
                const meta = getTipoMeta(r.tipo)
                return (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-surface-alt/45 border border-border flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center min-w-8 h-6 px-2 rounded-md text-[11px] font-mono font-semibold border shrink-0 mt-0.5 ${meta.badgeClass}`}
                      >
                        {meta.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-text1 leading-snug">
                          {meta.label}
                        </div>
                        {r.observaciones && (
                          <div className="flex items-start gap-1 text-[11px] text-text3 mt-1">
                            <FileText className="w-3 h-3 shrink-0 mt-0.5" />
                            <span className="leading-snug">{r.observaciones}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {r.fecha && (
                      <span className="text-[11px] font-mono text-text2 bg-surface px-2.5 py-1 rounded-lg border border-border shrink-0">
                        {formatFechaLegible(r.fecha, true)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}

export default MatrizReworkCellModal
