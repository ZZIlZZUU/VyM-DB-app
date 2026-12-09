import {
  Search,
  Users,
  Pencil,
  Power,
  PowerOff,
  Clock,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  RotateCcw,
} from 'lucide-react'
import { initials } from '../../../components/matriz/matrizUtils'
import { SkeletonList } from '../../../components/Skeleton'
import { Button } from '../../../components/ui/Button'
import { Badge } from '../../../components/ui/Badge'
import { Tooltip } from '../../../components/ui/Tooltip'
import { EmptyState } from '../../../components/ui/EmptyState'

function SortHeader({
  field,
  label,
  currentField,
  currentDir,
  onSort,
  className = '',
  align = 'left',
}) {
  const isActive = currentField === field
  const ariaSort = isActive
    ? currentDir === 'asc'
      ? 'ascending'
      : 'descending'
    : 'none'

  return (
    <th
      aria-sort={ariaSort}
      className={`py-2 px-3 font-mono uppercase text-[10px] tracking-wider hover:bg-surface-alt transition-colors select-none group ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`w-full py-1 px-1 flex items-center gap-1.5 cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
          align === 'right'
            ? 'justify-end'
            : align === 'center'
              ? 'justify-center'
              : 'justify-start'
        }`}
      >
        <span
          className={`transition-colors ${
            isActive
              ? 'text-text1 font-bold'
              : 'text-text3 group-hover:text-text2'
          }`}
        >
          {label}
        </span>
        <span
          className={`transition-colors shrink-0 ${
            isActive
              ? 'text-accent'
              : 'text-text3/50 group-hover:text-text2'
          }`}
        >
          {isActive ? (
            currentDir === 'asc' ? (
              <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 opacity-60 group-hover:opacity-100" />
          )}
        </span>
      </button>
    </th>
  )
}

export default function PersonasDesktop({
  loading,
  filtered,
  totalCount,
  searchVal,
  hasActiveFilters,
  onResetFilters,
  sortField,
  sortDirection,
  handleSort,
  currentYear,
  conteosAnio,
  coolingPorClave,
  startEdit,
  toggleActivo,
}) {
  return (
    <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-border bg-surface-alt/70 text-text2 font-medium select-none">
              <SortHeader
                field="clave"
                label="Clave"
                currentField={sortField}
                currentDir={sortDirection}
                onSort={handleSort}
                className="w-24"
              />
              <SortHeader
                field="nombre"
                label="Participante"
                currentField={sortField}
                currentDir={sortDirection}
                onSort={handleSort}
                className="min-w-[200px]"
              />
              <SortHeader
                field="lista"
                label="Lista"
                currentField={sortField}
                currentDir={sortDirection}
                onSort={handleSort}
                className="hidden sm:table-cell"
              />
              <SortHeader
                field="estatus"
                label="Estatus"
                currentField={sortField}
                currentDir={sortDirection}
                onSort={handleSort}
                className="hidden md:table-cell"
              />
              <SortHeader
                field="participaciones"
                label={`Part. ${currentYear}`}
                currentField={sortField}
                currentDir={sortDirection}
                onSort={handleSort}
                align="center"
                className="hidden lg:table-cell w-28 text-center"
              />
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider text-center hidden xl:table-cell w-36">
                Rotación
              </th>
              <SortHeader
                field="activo"
                label="Estado"
                currentField={sortField}
                currentDir={sortDirection}
                onSort={handleSort}
                align="center"
                className="w-28 text-center"
              />
              <th className="py-3 px-4 font-mono uppercase text-[10px] tracking-wider text-right w-28">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 px-4">
                  <SkeletonList rows={8} cols={5} />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 px-4">
                  <EmptyState
                    icon={searchVal ? Search : Users}
                    title="Sin participantes coincidentes"
                    description={
                      searchVal
                        ? `No se encontraron resultados para "${searchVal}".`
                        : 'No hay participantes registrados con los filtros seleccionados.'
                    }
                    action={
                      hasActiveFilters ? (
                        <Button
                          variant="secondary"
                          size="xs"
                          icon={RotateCcw}
                          onClick={onResetFilters}
                        >
                          Limpiar filtros
                        </Button>
                      ) : null
                    }
                  />
                </td>
              </tr>
            ) : (
              filtered.map(p => {
                const isFemenino = p.sexo === 'F'
                const isMat = p.lista === 'Mat'
                const partAnioCount = conteosAnio[p.clave] || 0
                const cool = coolingPorClave?.[p.clave]

                return (
                  <tr
                    key={p.clave}
                    onClick={() => startEdit(p)}
                    className={`group hover:bg-surface-alt/70 cursor-pointer transition-colors duration-150 ${
                      !p.activo ? 'opacity-55' : ''
                    }`}
                  >
                    {/* Clave */}
                    <td className="py-3 px-4 font-mono font-medium text-text2">
                      <span className="px-1.5 py-0.5 rounded bg-surface-alt border border-border text-[11px]">
                        {p.clave}
                      </span>
                    </td>

                    {/* Participante (Avatar + Nombre) */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border ${
                            isFemenino
                              ? 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20'
                              : 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
                          }`}
                        >
                          {initials(p.nombre)}
                        </div>
                        <div className="min-w-0 flex flex-col">
                          <span className="font-medium text-text1 text-xs truncate group-hover:text-accent transition-colors">
                            {p.nombre}
                          </span>
                          <span className="text-[10px] text-text3 lg:hidden">
                            {p.estatus} · {isMat ? 'Matriculados' : 'Anc/SM'} · {partAnioCount} part.
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Lista */}
                    <td className="py-3 px-4 hidden sm:table-cell">
                      <Badge
                        variant={isMat ? 'info' : 'warning'}
                        size="xs"
                      >
                        {isMat ? 'Matriculados' : 'Ancianos / SM'}
                      </Badge>
                    </td>

                    {/* Estatus */}
                    <td className="py-3 px-4 text-text2 hidden md:table-cell">
                      <span className="inline-flex items-center gap-1">
                        {p.estatus}
                      </span>
                    </td>

                    {/* Participaciones en el año */}
                    <td className="py-3 px-4 text-center hidden lg:table-cell">
                      {partAnioCount > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-accent-muted-bg text-accent border border-accent-muted-border">
                          {partAnioCount} part.
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono text-text3">
                          0 part.
                        </span>
                      )}
                    </td>

                    {/* Enfriamiento de rotación */}
                    <td className="py-3 px-4 text-center hidden xl:table-cell">
                      {cool ? (
                        <Badge
                          variant={cool.variant}
                          size="xs"
                          title={cool.detalle}
                        >
                          {cool.estado}
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-text3">—</span>
                      )}
                    </td>

                    {/* Estado Activo/Inactivo */}
                    <td className="py-3 px-4 text-center">
                      <Badge
                        variant={p.activo ? 'success' : 'neutral'}
                        size="xs"
                        dot
                      >
                        {p.activo ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </td>

                    {/* Acciones */}
                    <td className="py-3 px-4 text-right">
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={e => e.stopPropagation()}
                      >
                        <Tooltip content="Ver historial" side="left">
                          <Button
                            variant="ghost"
                            size="iconXs"
                            onClick={() => startEdit(p, 'historial')}
                            aria-label={`Ver historial de ${p.nombre}`}
                            className="text-text3 hover:text-text1"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </Button>
                        </Tooltip>

                        <Tooltip content="Editar detalles" side="left">
                          <Button
                            variant="ghost"
                            size="iconXs"
                            onClick={() => startEdit(p, 'perfil')}
                            aria-label={`Editar ${p.nombre}`}
                            className="text-text3 hover:text-text1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                        </Tooltip>

                        <Tooltip
                          content={
                            p.activo ? 'Deshabilitar participante' : 'Habilitar participante'
                          }
                          side="left"
                        >
                          <Button
                            variant="ghost"
                            size="iconXs"
                            onClick={() => toggleActivo(p)}
                            aria-label={p.activo ? 'Deshabilitar' : 'Habilitar'}
                            className={
                              p.activo
                                ? 'text-text3 hover:text-amber'
                                : 'text-text3 hover:text-accent'
                            }
                          >
                            {p.activo ? (
                              <PowerOff className="w-3.5 h-3.5" />
                            ) : (
                              <Power className="w-3.5 h-3.5" />
                            )}
                          </Button>
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer con conteo total de filas filtradas */}
      {!loading && filtered.length > 0 && (
        <div className="px-4 py-2.5 border-t border-border bg-surface-alt/50 flex items-center justify-between text-[11px] text-text3 font-mono select-none">
          <span>
            Mostrando {filtered.length} de {totalCount} participantes
          </span>
          <span>Catálogo de participantes</span>
        </div>
      )}
    </div>
  )
}
