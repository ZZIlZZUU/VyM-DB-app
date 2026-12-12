// Skeleton.jsx — placeholders animados para estados de carga

// Bloque genérico con pulso
export function SkeletonBlock({ className = '' }) {
  return (
    <div className={`bg-border rounded animate-pulse ${className}`} />
  )
}

// Fila tipo lista (Personas / Registros)
export function SkeletonRow({ cols = 3 }) {
  const widths = ['w-24', 'w-32', 'w-20', 'w-28', 'w-16']
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 border border-transparent rounded-lg">
      <SkeletonBlock className="w-8 h-8 rounded-full flex-shrink-0" />
      <div className="flex-1 flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <SkeletonBlock
            key={i}
            className={`h-3 ${widths[i % widths.length]}`}
          />
        ))}
      </div>
      <SkeletonBlock className="w-16 h-6 rounded-md" />
    </div>
  )
}

// Lista de N filas skeleton
export function SkeletonList({ rows = 6, cols = 3 }) {
  return (
    <div className="flex flex-col gap-1">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonRow key={i} cols={cols} />
      ))}
    </div>
  )
}

// Tarjeta skeleton para Programa
export function SkeletonCard() {
  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3">
        <div className="flex-1 flex flex-col gap-2">
          <SkeletonBlock className="h-3.5 w-48" />
          <SkeletonBlock className="h-2.5 w-32" />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {[0,1,2].map(i => <SkeletonBlock key={i} className="h-5 w-10 rounded" />)}
          </div>
          <div className="flex flex-col gap-1 min-w-[72px]">
            <div className="flex justify-between">
              <SkeletonBlock className="h-2.5 w-8" />
              <SkeletonBlock className="h-2.5 w-8" />
            </div>
            <SkeletonBlock className="h-2 w-full rounded-full" />
          </div>
          <SkeletonBlock className="h-4 w-4 rounded" />
        </div>
      </div>
    </div>
  )
}

// Pantalla de carga para Programa S-140 (fiel al layout Split-Pane maestro-detalle)
export function SkeletonPrograma({ cards = 5 }) {
  const railCount = Math.max(3, Number(cards) || 5)
  const secciones = [
    { tint: 'bg-teal-500/20', filas: 3 },
    { tint: 'bg-amber-500/20', filas: 3 },
    { tint: 'bg-rose-500/20', filas: 2 },
  ]

  return (
    <div className="space-y-4" aria-hidden="true">
      {/* Barra superior de pulso global del programa */}
      <div className="p-3.5 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SkeletonBlock className="h-3.5 w-32" />
          <SkeletonBlock className="h-6 w-44 rounded-full" />
          <SkeletonBlock className="h-5 w-28 rounded-full" />
          <SkeletonBlock className="h-5 w-24 rounded-full" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-7 w-40 rounded-lg" />
          <SkeletonBlock className="h-7 w-32 rounded-lg" />
        </div>
      </div>

      {/* Contenedor Maestro-Detalle (Split-Pane) */}
      <div className="grid grid-cols-1 lg:grid-cols-[296px_minmax(0,1fr)] xl:grid-cols-[316px_minmax(0,1fr)] gap-4 items-start">
        {/* Rail izquierdo de semanas */}
        <aside className="p-3.5 rounded-2xl bg-surface-alt/45 border border-border shadow-2xs space-y-3">
          {/* Buscador y pills de filtro */}
          <div className="space-y-2.5">
            <SkeletonBlock className="h-8 w-full rounded-lg" />
            <div className="flex items-center gap-1.5 flex-wrap">
              <SkeletonBlock className="h-6 w-16 rounded-full" />
              <SkeletonBlock className="h-6 w-20 rounded-full" />
              <SkeletonBlock className="h-6 w-16 rounded-full" />
              <SkeletonBlock className="h-6 w-22 rounded-full" />
            </div>
          </div>

          {/* Lista vertical en desktop */}
          <div className="hidden lg:block space-y-3 pt-1">
            <div className="px-1 flex items-center justify-between">
              <SkeletonBlock className="h-3 w-20" />
              <SkeletonBlock className="h-3 w-5" />
            </div>
            <div className="space-y-2">
              {Array.from({ length: railCount }).map((_, i) => (
                <div
                  key={i}
                  className={`relative rounded-xl border p-3 space-y-2 bg-surface ${
                    i === 0 ? 'border-accent/40 ring-1 ring-accent/15' : 'border-border'
                  }`}
                >
                  {i === 0 && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent/50" />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <SkeletonBlock className="h-3.5 w-32" />
                    <SkeletonBlock className="h-3 w-8" />
                  </div>
                  <SkeletonBlock className="h-2.5 w-24" />
                  <div className="flex items-center gap-1.5">
                    <SkeletonBlock className="h-4 w-16 rounded-full" />
                    {i === 0 && <SkeletonBlock className="h-4 w-12 rounded-full" />}
                  </div>
                  <SkeletonBlock className="h-1 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>

          {/* Tira horizontal en móvil / tablet (< lg) */}
          <div className="lg:hidden flex items-stretch gap-2 overflow-hidden pb-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className={`shrink-0 min-w-[175px] rounded-xl border px-3 py-2 space-y-2 bg-surface ${
                  i === 0 ? 'border-accent/40' : 'border-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <SkeletonBlock className="h-3 w-24" />
                  <SkeletonBlock className="h-2.5 w-7" />
                </div>
                <SkeletonBlock className="h-4 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </aside>

        {/* Lienzo derecho: detalle de semana activa */}
        <div className="min-w-0 bg-surface border border-border rounded-2xl overflow-hidden shadow-2xs">
          {/* Cabecera de la semana */}
          <div className="px-5 py-4 border-b border-border space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <SkeletonBlock className="h-5 w-48" />
                  <SkeletonBlock className="h-5 w-20 rounded-full" />
                </div>
                <div className="flex items-center gap-2.5">
                  <SkeletonBlock className="h-3 w-28" />
                  <SkeletonBlock className="h-3 w-36" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-8 w-24 rounded-lg" />
                <SkeletonBlock className="h-8 w-28 rounded-lg" />
                <SkeletonBlock className="h-8 w-8 rounded-lg" />
              </div>
            </div>
            {/* Barra de progreso de confirmación */}
            <SkeletonBlock className="h-1.5 w-full rounded-full" />
          </div>

          {/* Filtros de sección */}
          <div className="px-5 py-2.5 border-b border-border/70 flex items-center gap-2 overflow-hidden">
            {['w-14', 'w-16', 'w-16', 'w-12', 'w-24', 'w-14'].map((w, i) => (
              <SkeletonBlock key={i} className={`h-6 ${w} rounded-full shrink-0`} />
            ))}
          </div>

          {/* Secciones y filas de partes */}
          <div className="px-5 py-4 space-y-5">
            {secciones.map((sec, sIdx) => (
              <div key={sIdx} className="space-y-2">
                {/* Banda de sección */}
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className={`h-6 w-48 rounded-lg animate-pulse ${sec.tint}`} />
                  <SkeletonBlock className="h-3 w-24" />
                </div>
                {/* Filas de asignación */}
                <div className="divide-y divide-border/60 rounded-xl border border-border/70 overflow-hidden">
                  {Array.from({ length: sec.filas }).map((_, rIdx) => (
                    <div
                      key={rIdx}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4"
                    >
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <SkeletonBlock className="h-3.5 w-10 shrink-0" />
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <SkeletonBlock className="h-3.5 w-3/4 max-w-[260px]" />
                          <SkeletonBlock className="h-2.5 w-20" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:w-[270px] shrink-0">
                        <SkeletonBlock className="h-8 flex-1 rounded-lg" />
                        <SkeletonBlock className="h-8 w-8 rounded-lg shrink-0" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// Pantalla de carga para Calendario de la Congregación (cuadrícula mensual + inspector lateral)
export function SkeletonCalendario({ standalone = false }) {
  const filasSemanas = [
    { eventCols: { 1: 'bg-emerald-500/20' } },
    { eventCols: { 5: 'bg-purple-500/20' } },
    { eventCols: {} },
    { eventCols: { 1: 'bg-amber-500/20', 4: 'bg-sky-500/20', 5: 'bg-sky-500/20', 6: 'bg-sky-500/20' } },
    { eventCols: {} },
  ]

  return (
    <div
      className={standalone ? 'space-y-5 max-w-7xl mx-auto pb-14' : 'space-y-4'}
      aria-hidden="true"
    >
      {standalone && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <SkeletonBlock className="h-7 w-64 rounded-lg" />
              <SkeletonBlock className="h-6 w-32 rounded-full" />
            </div>
            <SkeletonBlock className="h-3.5 w-96 max-w-full" />
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-surface border border-border shadow-2xs overflow-hidden">
        {/* Barra superior: Mes/Año + navegación + toggle Mes/Agenda + Nuevo evento */}
        <div className="px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-border/80">
          <div className="flex items-center gap-2.5 flex-wrap">
            <SkeletonBlock className="h-8 w-36 rounded-lg" />
            <SkeletonBlock className="h-8 w-24 rounded-lg" />
            <div className="flex items-center gap-1">
              <SkeletonBlock className="h-7 w-7 rounded-lg" />
              <SkeletonBlock className="h-7 w-12 rounded-lg" />
              <SkeletonBlock className="h-7 w-7 rounded-lg" />
            </div>
          </div>

          <div className="flex items-center gap-2.5 justify-between lg:justify-end">
            <SkeletonBlock className="h-8 w-40 rounded-lg" />
            <SkeletonBlock className="h-8 w-32 rounded-lg" />
          </div>
        </div>

        {/* Sub-barra de filtros y checkbox S-140 */}
        <div className="px-4 py-2.5 sm:px-5 bg-surface-alt/40 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <SkeletonBlock className="h-6 w-16 rounded-lg" />
            <SkeletonBlock className="h-6 w-20 rounded-lg" />
            <SkeletonBlock className="h-6 w-32 rounded-lg" />
            <SkeletonBlock className="h-6 w-32 rounded-lg" />
          </div>
          <SkeletonBlock className="h-4 w-44" />
        </div>

        {/* Cuerpo principal: cuadrícula de 7 columnas + inspector derecho */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]">
          {/* Cuadrícula mensual */}
          <div className="min-w-0 xl:border-r border-border">
            {/* Cabecera Semana + Lun..Dom */}
            <div className="grid grid-cols-7 sm:grid-cols-[112px_repeat(7,minmax(0,1fr))] border-b border-border/80 bg-surface-alt/60">
              <div className="hidden sm:flex items-center px-2.5 py-2.5 border-r border-border/60">
                <SkeletonBlock className="h-2.5 w-14" />
              </div>
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="px-2 py-2.5 flex justify-center">
                  <SkeletonBlock className="h-2.5 w-7" />
                </div>
              ))}
            </div>

            {/* 5 filas semanales */}
            <div className="divide-y divide-border/60">
              {filasSemanas.map((fila, fIdx) => (
                <div
                  key={fIdx}
                  className="grid grid-cols-7 sm:grid-cols-[112px_repeat(7,minmax(0,1fr))]"
                >
                  {/* Carril de semana S-140 */}
                  <div className="hidden sm:flex flex-col justify-between p-2.5 border-r border-border/60 bg-surface-alt/25 gap-2">
                    <div className="space-y-1.5">
                      <SkeletonBlock className="h-3 w-16" />
                      <SkeletonBlock className="h-2.5 w-20" />
                    </div>
                    <SkeletonBlock className="h-4 w-14 rounded-full" />
                  </div>

                  {/* 7 celdas de día */}
                  {Array.from({ length: 7 }).map((_, dIdx) => {
                    const pillTint = fila.eventCols[dIdx]
                    return (
                      <div
                        key={dIdx}
                        className="min-h-[82px] p-2 border-r border-border/40 last:border-r-0 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <SkeletonBlock className="h-4 w-5 rounded-full" />
                          {(dIdx === 1 || dIdx === 5) && (
                            <SkeletonBlock className="h-1.5 w-1.5 rounded-full" />
                          )}
                        </div>
                        {pillTint && (
                          <div className={`h-5 w-full rounded-md animate-pulse ${pillTint}`} />
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Panel Inspector derecho */}
          <aside className="p-4 space-y-5 bg-surface-alt/20">
            {/* Día seleccionado */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <SkeletonBlock className="h-2.5 w-24" />
                <SkeletonBlock className="h-4 w-12 rounded-full" />
              </div>
              <div className="p-3 rounded-xl bg-surface border border-border space-y-2.5">
                <SkeletonBlock className="h-4 w-40" />
                <SkeletonBlock className="h-3 w-32" />
                <SkeletonBlock className="h-8 w-full rounded-lg" />
              </div>
            </div>

            {/* Semana seleccionada */}
            <div className="pt-4 border-t border-border/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <SkeletonBlock className="h-2.5 w-28" />
                <SkeletonBlock className="h-4 w-16 rounded-full" />
              </div>
              <div className="p-3 rounded-xl bg-surface border border-border space-y-2.5">
                <SkeletonBlock className="h-3.5 w-36" />
                <SkeletonBlock className="h-3 w-28" />
                <div className="space-y-1.5 pt-1">
                  <SkeletonBlock className="h-3 w-full" />
                  <SkeletonBlock className="h-3 w-5/6" />
                </div>
                <SkeletonBlock className="h-8 w-full rounded-lg" />
              </div>
            </div>

            {/* Próximos eventos */}
            <div className="pt-4 border-t border-border/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <SkeletonBlock className="h-2.5 w-28" />
                <SkeletonBlock className="h-2.5 w-4" />
              </div>
              <div className="space-y-1.5">
                {[0, 1, 2].map(i => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl bg-surface border border-border space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SkeletonBlock className="h-3 w-36" />
                      <SkeletonBlock className="h-2.5 w-12" />
                    </div>
                    <SkeletonBlock className="h-2.5 w-24" />
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

// Pantalla de carga para Matriz Anual (tabla cruzada persona × 12 meses en escritorio + tarjetas en móvil)
export function SkeletonMatrizAnual({ standalone = false, rows = 9 }) {
  const badgeTints = [
    'bg-teal-500/20',
    'bg-amber-500/20',
    'bg-rose-500/20',
    'bg-blue-500/20',
    'bg-purple-500/20',
  ]

  return (
    <div className="space-y-3" aria-hidden="true">
      {standalone && (
        <div className="space-y-3">
          {/* Cabecera + tabs + controles */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SkeletonBlock className="h-7 w-44 rounded-lg" />
              <SkeletonBlock className="h-6 w-20 rounded-full" />
            </div>
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-8 w-48 rounded-lg" />
              <SkeletonBlock className="h-8 w-24 rounded-lg" />
              <SkeletonBlock className="h-8 w-28 rounded-lg" />
            </div>
          </div>

          {/* Barra de búsqueda y chips de asignaciones */}
          <div className="p-3 rounded-2xl bg-surface border border-border space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <SkeletonBlock className="h-8 w-56 rounded-lg" />
              <SkeletonBlock className="h-6 w-20 rounded-full" />
              <SkeletonBlock className="h-6 w-24 rounded-full" />
              <SkeletonBlock className="h-6 w-28 rounded-full" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-border/50">
              {Array.from({ length: 8 }).map((_, i) => (
                <SkeletonBlock key={i} className="h-5 w-14 rounded-md" />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Escritorio: tabla cruzada sticky (Participante × 12 meses + Total) */}
      <div className="hidden md:block rounded-2xl border border-border bg-surface overflow-hidden shadow-2xs">
        <div className="overflow-x-hidden">
          <div className="grid grid-cols-[220px_repeat(12,minmax(0,1fr))_60px] bg-surface-alt border-b border-border">
            <div className="px-3.5 py-2.5 border-r border-border flex items-center">
              <SkeletonBlock className="h-3 w-28" />
            </div>
            {Array.from({ length: 12 }).map((_, mIdx) => (
              <div
                key={mIdx}
                className="px-1.5 py-2 border-r border-border/50 flex flex-col items-center gap-1"
              >
                <SkeletonBlock className="h-2.5 w-7" />
                <SkeletonBlock className="h-2 w-4" />
              </div>
            ))}
            <div className="px-2 py-2.5 flex justify-center items-center">
              <SkeletonBlock className="h-2.5 w-8" />
            </div>
          </div>

          <div className="divide-y divide-border/60">
            {Array.from({ length: rows }).map((_, rIdx) => (
              <div
                key={rIdx}
                className="grid grid-cols-[220px_repeat(12,minmax(0,1fr))_60px] items-center"
              >
                {/* Columna de participante */}
                <div className="px-3.5 py-2.5 border-r border-border flex items-center gap-2.5">
                  <SkeletonBlock className="h-5 w-11 rounded shrink-0" />
                  <div className="space-y-1 flex-1 min-w-0">
                    <SkeletonBlock className="h-3 w-28" />
                    <SkeletonBlock className="h-2 w-16" />
                  </div>
                </div>

                {/* 12 celdas de mes */}
                {Array.from({ length: 12 }).map((_, mIdx) => {
                  const hasBadge = (rIdx * 5 + mIdx * 3) % 4 === 0
                  const tint = badgeTints[(rIdx + mIdx) % badgeTints.length]
                  return (
                    <div
                      key={mIdx}
                      className="px-1.5 py-2.5 border-r border-border/40 flex items-center justify-center"
                    >
                      {hasBadge ? (
                        <div className={`h-5 w-10 rounded-md animate-pulse ${tint}`} />
                      ) : (
                        <SkeletonBlock className="h-1.5 w-3 rounded-full opacity-40" />
                      )}
                    </div>
                  )
                })}

                {/* Columna Total */}
                <div className="px-2 py-2.5 flex justify-center">
                  <SkeletonBlock className="h-5 w-7 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Móvil (< md): tarjetas apiladas de participantes */}
      <div className="md:hidden space-y-2.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="p-3.5 rounded-2xl bg-surface border border-border space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-5 w-11 rounded" />
                <SkeletonBlock className="h-3.5 w-36" />
              </div>
              <SkeletonBlock className="h-5 w-8 rounded-full" />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {Array.from({ length: 6 }).map((_, cIdx) => (
                <SkeletonBlock key={cIdx} className="h-7 w-full rounded-lg" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}