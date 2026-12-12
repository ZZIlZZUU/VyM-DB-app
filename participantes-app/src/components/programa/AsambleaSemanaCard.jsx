// src/components/programa/AsambleaSemanaCard.jsx — Tarjeta enriquecida de semana de asamblea o cancelada en Programa
import { Calendar, Clock, BookOpen, ExternalLink, FileText, Compass } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { resolverDatosAsambleaEvento } from '../../lib/programasAsamblea'

export default function AsambleaSemanaCard({ impacto, notaFinal }) {
  if (!impacto) return null

  const datosAsamblea = impacto.esAsamblea
    ? resolverDatosAsambleaEvento(impacto.evento, supabase)
    : null

  const tieneDetalleAC = Boolean(
    datosAsamblea && (datosAsamblea.tienePrograma || datosAsamblea.subtipo)
  )

  if (!tieneDetalleAC) {
    return (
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
              <span className="text-xs text-text3 font-mono">{impacto.fechaEfectiva}</span>
            )}
          </div>
          <h4 className="text-base font-bold text-text1">{impacto.tituloEvento}</h4>
          {(impacto.motivo || impacto.descripcion) && (
            <p className="text-xs text-text2 leading-relaxed">
              {impacto.motivo || impacto.descripcion}
            </p>
          )}
          <p className="text-[11px] text-text3 pt-1">
            {notaFinal ||
              'Durante esta semana no se programa la reunión de entre semana en la congregación.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl overflow-hidden border border-purple-200/80 dark:border-purple-800/45 bg-gradient-to-br from-purple-500/10 via-purple-500/4 to-surface/95 shadow-xs">
      {datosAsamblea.imagen_url && (
        <div className="relative w-full max-h-56 overflow-hidden bg-zinc-900/15 border-b border-purple-200/60 dark:border-purple-800/35">
          <img
            src={datosAsamblea.imagen_url}
            alt={datosAsamblea.tema || datosAsamblea.titulo_evento}
            className="w-full h-full max-h-56 object-cover"
          />
        </div>
      )}

      <div className="p-5 space-y-3.5">
        {/* Badges y metadatos superiores */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-200/70 dark:bg-purple-800/60 text-purple-900 dark:text-purple-100">
            Asamblea de Circuito
          </span>
          {datosAsamblea.subtipo_label && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-purple-500/12 border border-purple-500/25 text-purple-800 dark:text-purple-200">
              {datosAsamblea.subtipo_label}
            </span>
          )}
          {datosAsamblea.anio_servicio && (
            <span className="text-[11px] font-mono text-text3">
              {datosAsamblea.anio_servicio}
            </span>
          )}
        </div>

        {/* Tema principal y texto bíblico */}
        <div className="space-y-1">
          <h4 className="text-lg font-bold text-text1 leading-snug">
            {datosAsamblea.tema ? `“${datosAsamblea.tema}”` : datosAsamblea.titulo_evento}
          </h4>
          {datosAsamblea.texto_biblico && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-700 dark:text-purple-300">
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{datosAsamblea.texto_biblico}</span>
            </div>
          )}
        </div>

        {/* Fecha y hora agendadas */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text2">
          {datosAsamblea.fecha_legible && (
            <span className="inline-flex items-center gap-1.5 font-medium text-text1">
              <Calendar className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span className="capitalize">{datosAsamblea.fecha_legible}</span>
            </span>
          )}
          {datosAsamblea.hora_inicio_12 && (
            <span className="inline-flex items-center gap-1.5 font-mono text-text1">
              <Clock className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span>Inicio: {datosAsamblea.hora_inicio_12}</span>
            </span>
          )}
        </div>

        {datosAsamblea.descripcion && (
          <p className="text-xs text-text2 leading-relaxed bg-surface/70 border border-border/70 rounded-xl px-3 py-2">
            {datosAsamblea.descripcion}
          </p>
        )}

        {/* Indicaciones para encontrar el programa */}
        {datosAsamblea.indicaciones_busqueda && (
          <div className="rounded-xl bg-surface/80 dark:bg-zinc-900/50 border border-border/80 px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10.5px] font-mono font-semibold uppercase tracking-wider text-text3">
              <Compass className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span>Cómo encontrar el programa</span>
            </div>
            <div className="text-[11.5px] text-text2 space-y-0.5 leading-snug">
              <p className="m-0">
                <strong className="text-text1">JW Library:</strong>{' '}
                {datosAsamblea.indicaciones_busqueda.jwLibrary}
              </p>
              <p className="m-0">
                <strong className="text-text1">JW.org:</strong>{' '}
                {datosAsamblea.indicaciones_busqueda.jwOrg}{' '}
                <span className="font-mono text-[10.5px] text-text3">
                  ({datosAsamblea.indicaciones_busqueda.urlCorta})
                </span>
              </p>
            </div>
          </div>
        )}

        {/* Enlaces rápidos y aviso de reunión */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-border/60">
          <p className="text-[11px] text-text3 m-0">
            {notaFinal ||
              'Durante esta semana no se programa la reunión de entre semana en la congregación.'}
          </p>
          <div className="flex items-center gap-3 text-xs shrink-0">
            {datosAsamblea.jw_org_url && (
              <a
                href={datosAsamblea.jw_org_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                <span>Ver en JW.org</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {datosAsamblea.pdf_url && (
              <a
                href={datosAsamblea.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-text2 hover:text-text1 hover:underline"
              >
                <FileText className="w-3 h-3" />
                <span>PDF</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
