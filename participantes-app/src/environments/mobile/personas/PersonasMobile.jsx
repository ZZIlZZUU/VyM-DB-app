import {
  Users,
  Pencil,
  Power,
  PowerOff,
  Clock,
  RotateCcw,
} from 'lucide-react'
import { initials } from '../../../components/matriz/matrizUtils'
import { SkeletonList } from '../../../components/Skeleton'
import { Button } from '../../../components/ui/Button'
import { Badge } from '../../../components/ui/Badge'
import { EmptyState } from '../../../components/ui/EmptyState'

export function PersonasMobile({
  loading,
  filtered,
  totalCount,
  searchVal,
  hasActiveFilters,
  onResetFilters,
  currentYear,
  conteosAnio,
  coolingPorClave,
  startEdit,
  toggleActivo,
}) {
  if (loading) {
    return (
      <div className="bg-surface border border-border rounded-2xl p-4">
        <SkeletonList rows={6} cols={3} />
      </div>
    )
  }

  if (filtered.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-2xl py-10 px-4">
        <EmptyState
          icon={Users}
          title="Sin participantes coincidentes"
          description={
            searchVal
              ? `No se encontraron resultados para "${searchVal}".`
              : 'No hay participantes en esta vista con los filtros seleccionados.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" size="sm" icon={RotateCcw} onClick={onResetFilters}>
                Limpiar filtros
              </Button>
            ) : null
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1 text-[11px] text-text3">
        <span>
          Mostrando <strong className="text-text2">{filtered.length}</strong> de {totalCount}
        </span>
        <span className="font-mono">Toca para ver perfil o historial</span>
      </div>

      <div className="space-y-2">
        {filtered.map(p => {
          const countAnio =
            typeof conteosAnio?.get === 'function'
              ? conteosAnio.get(p.clave) || 0
              : conteosAnio?.[p.clave] || 0
          const cool = coolingPorClave?.[p.clave]
          return (
            <div
              key={p.clave}
              onClick={() => startEdit(p, 'perfil')}
              className={`bg-surface border border-border rounded-2xl p-3.5 shadow-2xs transition-colors active:bg-surface-alt/80 cursor-pointer ${
                !p.activo ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2.5">
                {/* Avatar + Nombre + Metadatos */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border ${
                      p.sexo === 'F'
                        ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25'
                        : 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25'
                    }`}
                  >
                    {initials(p.nombre)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-text1 truncate">
                        {p.nombre}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.activo ? 'bg-accent' : 'bg-text3/50'
                        }`}
                        title={p.activo ? 'Activo' : 'Inactivo'}
                      />
                    </div>
                    <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                      <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-surface-alt text-text2 border border-border">
                        {p.clave}
                      </span>
                      <Badge variant={p.lista === 'Mat' ? 'info' : 'warning'} size="xs">
                        {p.estatus}
                      </Badge>
                      {cool && (
                        <Badge variant={cool.variant} size="xs">
                          {cool.estado}
                        </Badge>
                      )}
                      <span className="text-[10px] font-mono text-text3">
                        · {countAnio} en {currentYear}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Acciones táctiles rápidas */}
                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={e => e.stopPropagation()}
                >
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => startEdit(p, 'historial')}
                    aria-label="Ver historial"
                    title="Ver historial"
                    className="min-w-[36px] min-h-[36px]"
                  >
                    <Clock className="w-4 h-4 text-text2" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => startEdit(p, 'perfil')}
                    aria-label="Editar perfil"
                    title="Editar perfil"
                    className="min-w-[36px] min-h-[36px]"
                  >
                    <Pencil className="w-4 h-4 text-text2" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => toggleActivo(p)}
                    aria-label={p.activo ? 'Desactivar' : 'Activar'}
                    title={p.activo ? 'Desactivar' : 'Activar'}
                    className={`min-w-[36px] min-h-[36px] ${
                      p.activo
                        ? 'text-text3 hover:text-amber'
                        : 'text-accent hover:opacity-80'
                    }`}
                  >
                    {p.activo ? (
                      <PowerOff className="w-4 h-4" />
                    ) : (
                      <Power className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default PersonasMobile
