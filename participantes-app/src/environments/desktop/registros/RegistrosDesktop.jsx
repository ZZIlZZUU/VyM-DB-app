import {
  Search,
  Trash2,
  Edit2,
  FileText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { formatFechaLegible } from '../../../lib/fechas'
import { normalizarTipo } from '../../../lib/asignacionesSugeridas'
import { BADGE_STYLES, TIPO_LABEL, initials } from '../../../components/matriz/matrizUtils'
import { SkeletonList } from '../../../components/Skeleton'
import { Button } from '../../../components/ui/Button'
import { Select } from '../../../components/ui/Select'
import { EmptyState } from '../../../components/ui/EmptyState'

export default function RegistrosDesktop({
  loading,
  personas,
  allPersonas,
  filtered,
  paginated,
  search,
  setSearch,
  filterMes,
  setFilterMes,
  filterLista,
  setFilterLista,
  modoSeleccion,
  seleccionados,
  setSeleccionados,
  startEdit,
  handleDelete,
  page,
  setPage,
  pageSize,
  setPageSize,
  totalRecords,
  totalUnfiltered = totalRecords,
  totalPages,
  startIndex,
  endIndex,
}) {
  const hasFilters = Boolean(search || filterMes || filterLista)
  const allPageSelected =
    paginated.length > 0 && paginated.every(r => seleccionados.has(r.id))
  const somePageSelected =
    paginated.some(r => seleccionados.has(r.id)) && !allPageSelected

  return (
    <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs">
      <div className="max-h-[calc(100vh-260px)] overflow-auto">
        <table className="w-full text-left text-xs border-collapse min-w-max">
          <thead className="sticky top-0 z-10 bg-surface-alt/95 backdrop-blur-xs border-b border-border text-text2 select-none">
            <tr>
              {modoSeleccion && (
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    ref={el => {
                      if (el) {
                        el.indeterminate = somePageSelected
                      }
                    }}
                    onChange={e => {
                      setSeleccionados(prev => {
                        const next = new Set(prev)
                        paginated.forEach(r => {
                          if (e.target.checked) next.add(r.id)
                          else next.delete(r.id)
                        })
                        return next
                      })
                    }}
                    title="Seleccionar página actual"
                    aria-label="Seleccionar página actual"
                    className="w-3.5 h-3.5 accent-accent cursor-pointer rounded"
                  />
                </th>
              )}
              <th className="py-3 px-4 w-20 font-mono uppercase text-[10px] tracking-wider">
                ID
              </th>
              <th className="py-3 px-4 w-32 font-mono uppercase text-[10px] tracking-wider">
                Fecha
              </th>
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider min-w-[200px]">
                Participante
              </th>
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider text-center w-28">
                Tipo
              </th>
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider text-center w-20">
                Peso
              </th>
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider">
                Observaciones
              </th>
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider text-right w-24">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={modoSeleccion ? 8 : 7} className="py-8 px-4">
                  <SkeletonList rows={8} cols={4} />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={modoSeleccion ? 8 : 7} className="py-8 px-4">
                  <EmptyState
                    icon={hasFilters ? Search : FileText}
                    title="Sin asignaciones coincidentes"
                    description={
                      hasFilters
                        ? 'No se encontraron registros de participaciones con los filtros seleccionados.'
                        : 'Aún no hay registros de participaciones en este periodo.'
                    }
                    action={
                      hasFilters ? (
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setSearch('')
                            setFilterMes('')
                            setFilterLista('')
                          }}
                        >
                          Limpiar filtros
                        </Button>
                      ) : null
                    }
                  />
                </td>
              </tr>
            ) : (
              paginated.map(r => {
                const persona =
                  personas.find(p => p.clave === r.clave) ||
                  allPersonas?.find(p => p.clave === r.clave)
                const isFemenino = persona?.sexo === 'F'
                const isSelected = seleccionados.has(r.id)
                const tipoCanon = normalizarTipo(r.tipo) || r.tipo
                const tipoLabel = TIPO_LABEL[tipoCanon] || TIPO_LABEL[r.tipo] || tipoCanon

                return (
                  <tr
                    key={r.id}
                    onClick={() => {
                      if (modoSeleccion) {
                        setSeleccionados(prev => {
                          const next = new Set(prev)
                          if (next.has(r.id)) {
                            next.delete(r.id)
                          } else {
                            next.add(r.id)
                          }
                          return next
                        })
                      } else {
                        startEdit(r)
                      }
                    }}
                    className={`group hover:bg-surface-alt/70 cursor-pointer transition-colors ${
                      isSelected ? 'bg-accent-muted-bg/60' : ''
                    }`}
                  >
                    {modoSeleccion && (
                      <td
                        className="py-3 px-3 text-center"
                        onClick={e => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            setSeleccionados(prev => {
                              const next = new Set(prev)
                              if (next.has(r.id)) {
                                next.delete(r.id)
                              } else {
                                next.add(r.id)
                              }
                              return next
                            })
                          }}
                          className="w-3.5 h-3.5 accent-accent cursor-pointer rounded"
                        />
                      </td>
                    )}

                    {/* ID */}
                    <td className="py-3 px-4 font-mono text-text3 text-[11px]">
                      #{r.id}
                    </td>

                    {/* Fecha */}
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span className="font-medium text-text1 block">
                        {formatFechaLegible(r.fecha)}
                      </span>
                      <span className="text-[10px] text-text3 font-mono">
                        {r.mes || '—'}
                      </span>
                    </td>

                    {/* Participante */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 border ${
                            isFemenino
                              ? 'bg-purple-500/10 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40'
                              : 'bg-blue-500/10 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40'
                          }`}
                        >
                          {initials(persona?.nombre || r.nombre)}
                        </div>
                        <div className="min-w-0 flex flex-col">
                          <span className="font-medium text-text1 text-xs truncate">
                            {persona?.nombre || r.nombre || r.clave}
                          </span>
                          <span className="font-mono text-[10px] text-text3">
                            {r.clave} · {r.lista}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Tipo */}
                    <td className="py-3 px-4 text-center">
                      <span
                        title={tipoLabel}
                        className={`inline-flex items-center justify-center min-w-6 h-5 px-2 rounded text-xs font-semibold font-mono border ${
                          BADGE_STYLES[tipoCanon] ||
                          BADGE_STYLES[r.tipo] ||
                          'bg-surface-alt text-text2 border-border'
                        }`}
                      >
                        {tipoCanon}
                      </span>
                    </td>

                    {/* Peso */}
                    <td className="py-3 px-4 text-center font-mono text-xs text-text3">
                      {r.peso ?? 1}
                    </td>

                    {/* Observaciones */}
                    <td className="py-3 px-4 text-text2 text-xs truncate max-w-xs">
                      {r.observaciones || '—'}
                    </td>

                    {/* Acciones */}
                    <td
                      className="py-3 px-4 text-right"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="iconXs"
                          onClick={() => startEdit(r)}
                          aria-label="Editar registro"
                          title="Editar registro"
                          className="text-text3 hover:text-text1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="dangerGhost"
                          size="iconXs"
                          onClick={() => handleDelete(r.id)}
                          aria-label="Eliminar registro"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      {filtered.length > 0 && (
        <div className="px-4 py-3 border-t border-border bg-surface-alt/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs select-none">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              icon={ChevronLeft}
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <span className="font-mono text-text3 px-1">
              Página <strong className="text-text1">{page}</strong> de {totalPages}
            </span>
            <Button
              variant="outline"
              size="xs"
              iconRight={ChevronRight}
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            >
              Siguiente
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-32">
              <Select
                value={pageSize}
                onChange={e => setPageSize(Number(e.target.value))}
                size="sm"
              >
                {[25, 50, 100, 250].map(n => (
                  <option key={n} value={n}>
                    {n} por pág.
                  </option>
                ))}
              </Select>
            </div>
            <span className="font-mono text-text3">
              {startIndex + 1}–{endIndex} de {totalRecords}
              {totalUnfiltered != null && totalUnfiltered !== totalRecords
                ? ` (filtrado de ${totalUnfiltered})`
                : ''}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
