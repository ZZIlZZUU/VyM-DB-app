// src/components/S140PlantillaMenu.jsx — Panel interactivo de personalización de plantilla S-140
import { useRef } from 'react'
import {
  Palette,
  Image as ImageIcon,
  Layers,
  SlidersHorizontal,
  RotateCcw,
  Save,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react'
import { Button } from './ui/Button'
import { Badge } from './ui/Badge'
import { S140_PALETAS, resolverColoresPlantilla } from '../lib/s140PlantillaConfig'

function SwitchRow({ label, description, checked, onChange }) {
  return (
    <label className="flex items-start justify-between gap-3 py-1.5 cursor-pointer select-none group">
      <div className="min-w-0">
        <div className="text-xs font-medium text-text1 group-hover:text-accent transition-colors">
          {label}
        </div>
        {description && (
          <div className="text-[11px] text-text3 leading-snug">{description}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
          checked
            ? 'bg-accent border-accent'
            : 'bg-zinc-200 dark:bg-zinc-700 border-border'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}

export default function S140PlantillaMenu({
  plantilla,
  onChange,
  onReset,
  onSave,
  saving = false,
  hasChanges = false,
  saveStatus = null, // { type: 'success' | 'error', text: string } | null
  epubStatus = { loading: false, stats: null },
  onUploadLocalEpub,
  onClose,
  showHeader = true,
}) {
  const fileInputRef = useRef(null)
  const coloresActivos = resolverColoresPlantilla(plantilla)

  function updateField(patch) {
    onChange({ ...plantilla, ...patch })
  }

  function updateColorPersonalizado(key, value) {
    onChange({
      ...plantilla,
      paletaId: 'personalizado',
      coloresPersonalizados: {
        ...plantilla.coloresPersonalizados,
        [key]: String(value || '').toUpperCase(),
      },
    })
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (file && onUploadLocalEpub) {
      onUploadLocalEpub(file)
    }
    e.target.value = ''
  }

  const stats = epubStatus?.stats
  const necesitaEpub = plantilla.mostrarImagenesEpub || plantilla.densidad !== 'baja'

  return (
    <div className="flex flex-col h-full bg-surface text-text1">
      {showHeader && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-accent/12 border border-accent/25 flex items-center justify-center text-accent">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-semibold text-text1 leading-tight">
                Personalizar plantilla
              </h2>
              <p className="text-[10.5px] text-text3">
                Vista previa, PDF y Word (.docx)
              </p>
            </div>
          </div>
          {onClose && (
            <Button
              variant="ghost"
              size="iconXs"
              onClick={onClose}
              aria-label="Cerrar panel de plantilla"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* ── 1. COLORES DE CABECERAS ── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text3 font-semibold">
              <Palette className="w-3.5 h-3.5 text-text2" />
              Colores de cabeceras
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {Object.values(S140_PALETAS).map(pal => {
              const isSelected = plantilla.paletaId === pal.id
              const previewCols =
                pal.id === 'personalizado'
                  ? [
                      plantilla.coloresPersonalizados.tb,
                      plantilla.coloresPersonalizados.smt,
                      plantilla.coloresPersonalizados.vc,
                    ]
                  : [pal.tb, pal.smt, pal.vc]

              return (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => updateField({ paletaId: pal.id })}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-accent bg-accent/8 ring-1 ring-accent/30'
                      : 'border-border bg-surface-alt/40 hover:bg-surface-alt hover:border-border2'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-text1 truncate">
                      {pal.label}
                    </div>
                    <div className="text-[10.5px] text-text3 truncate">
                      {pal.id === 'clasico'
                        ? '#5C5D5F · #C18626 · #942926'
                        : pal.desc}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {previewCols.map((hex, i) => (
                      <span
                        key={i}
                        className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/20"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </button>
              )
            })}
          </div>

          {plantilla.paletaId === 'personalizado' && (
            <div className="p-2.5 rounded-xl bg-surface-alt/60 border border-border grid grid-cols-3 gap-2">
              {[
                { key: 'tb', label: 'Tesoros', val: coloresActivos.tb },
                { key: 'smt', label: 'Maestros', val: coloresActivos.smt },
                { key: 'vc', label: 'Vida Crist.', val: coloresActivos.vc },
              ].map(item => (
                <label
                  key={item.key}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <input
                    type="color"
                    value={item.val}
                    onChange={e => updateColorPersonalizado(item.key, e.target.value)}
                    className="w-8 h-6 rounded border border-border cursor-pointer bg-transparent p-0"
                    aria-label={`Color ${item.label}`}
                  />
                  <span className="text-[10px] font-medium text-text2">{item.label}</span>
                  <span className="text-[9.5px] font-mono text-text3">{item.val}</span>
                </label>
              ))}
            </div>
          )}

          <SwitchRow
            label="Íconos en cabeceras"
            description="Adaptados al color activo de cada sección"
            checked={plantilla.mostrarIconosSeccion}
            onChange={v => updateField({ mostrarIconosSeccion: v })}
          />
        </section>

        <div className="border-t border-border/70" />

        {/* ── 2. IMÁGENES DEL PROGRAMA (EPUB) ── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text3 font-semibold">
              <ImageIcon className="w-3.5 h-3.5 text-text2" />
              Imágenes del programa
            </span>
            {plantilla.mostrarImagenesEpub && (
              <Badge variant="info" size="xs">
                EPUB
              </Badge>
            )}
          </div>

          <SwitchRow
            label="Ilustración en semanas de asamblea"
            description="Muestra el banner oficial de JW.org en el aviso de asamblea"
            checked={plantilla.mostrarImagenAsamblea !== false}
            onChange={v => updateField({ mostrarImagenAsamblea: v })}
          />

          <SwitchRow
            label="Incluir ilustraciones semanales"
            description="Extrae la imagen de cada semana de la Guía EPUB"
            checked={plantilla.mostrarImagenesEpub}
            onChange={v => updateField({ mostrarImagenesEpub: v })}
          />

          {plantilla.mostrarImagenesEpub && (
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'banner', label: 'Banner superior' },
                { id: 'lateral', label: 'Miniatura lateral' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField({ estiloImagenEpub: opt.id })}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    plantilla.estiloImagenEpub === opt.id
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border bg-surface-alt/40 text-text2 hover:text-text1'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="border-t border-border/70" />

        {/* ── 3. DENSIDAD DE INFORMACIÓN ── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-text3 font-semibold">
              <Layers className="w-3.5 h-3.5 text-text2" />
              Densidad de información
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-alt/80 border border-border">
            {[
              { id: 'baja', label: 'Baja' },
              { id: 'media', label: 'Media' },
              { id: 'densa', label: 'Densa' },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateField({ densidad: opt.id })}
                className={`py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  plantilla.densidad === opt.id
                    ? 'bg-surface text-text1 shadow-xs border border-border'
                    : 'text-text3 hover:text-text1'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-text3 leading-snug">
            {plantilla.densidad === 'baja' &&
              'Predeterminada: solo títulos de parte, duración y participantes.'}
            {plantilla.densidad === 'media' &&
              'Incluye citas bíblicas, publicaciones de referencia y núcleo breve de SMT.'}
            {plantilla.densidad === 'densa' &&
              'Incluye las indicaciones completas y puntos de estudio de la Guía de Actividades.'}
          </p>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-text2">Semanas por página</div>
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'auto', label: 'Auto' },
                { id: 1, label: '1 / pág.' },
                { id: 2, label: '2 / pág.' },
              ].map(opt => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => updateField({ semanasPorPagina: opt.id })}
                  className={`py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    plantilla.semanasPorPagina === opt.id
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border bg-surface-alt/40 text-text2 hover:text-text1'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {necesitaEpub && (
            <div className="p-2.5 rounded-xl bg-surface-alt/60 border border-border space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                {epubStatus?.loading ? (
                  <span className="inline-flex items-center gap-1.5 text-text2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                    Extrayendo datos del EPUB...
                  </span>
                ) : stats ? (
                  <span className="text-text2 leading-snug">
                    {plantilla.mostrarImagenesEpub && (
                      <span className="block">
                        Imágenes: <strong>{stats.conImagen}</strong>/{stats.total} sem.
                      </span>
                    )}
                    {plantilla.densidad !== 'baja' && (
                      <span className="block">
                        Referencias: <strong>{stats.conDetalle}</strong> sem.
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-text3">Sin EPUB cargado en sesión</span>
                )}
              </div>

              {onUploadLocalEpub && (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".epub"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    icon={Upload}
                    onClick={() => fileInputRef.current?.click()}
                    disabled={epubStatus?.loading}
                    className="w-full"
                  >
                    Cargar .epub local
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>

        <div className="border-t border-border/70" />

        {/* ── 4. OPCIONES DE FORMATO ── */}
        <section className="space-y-1">
          <span className="text-[11px] font-mono uppercase tracking-wider text-text3 font-semibold block mb-1.5">
            Opciones de formato
          </span>

          <SwitchRow
            label="Mostrar horarios"
            checked={plantilla.mostrarHorarios}
            onChange={v => updateField({ mostrarHorarios: v })}
          />
          <SwitchRow
            label="Mostrar duraciones"
            checked={plantilla.mostrarDuraciones}
            onChange={v => updateField({ mostrarDuraciones: v })}
          />
          <SwitchRow
            label="Abreviar nombres largos"
            checked={plantilla.abreviarNombres}
            onChange={v => updateField({ abreviarNombres: v })}
          />
          <SwitchRow
            label="Pie oficial (S-140-S 11/23)"
            checked={plantilla.mostrarPieOficial}
            onChange={v => updateField({ mostrarPieOficial: v })}
          />
        </section>
      </div>

      {/* ── PIE DE ACCIONES ── */}
      <div className="px-4 py-3 border-t border-border bg-surface-alt/50 space-y-2 shrink-0">
        {saveStatus && (
          <div
            className={`flex items-start gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border ${
              saveStatus.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
            }`}
          >
            {saveStatus.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            )}
            <span className="leading-snug">{saveStatus.text}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={RotateCcw}
            onClick={onReset}
            disabled={saving}
            title="Volver a la configuración estándar"
          >
            Restablecer
          </Button>
          <Button
            type="button"
            variant="accent"
            size="sm"
            icon={Save}
            loading={saving}
            onClick={onSave}
            className="flex-1"
          >
            {hasChanges ? 'Guardar cambios' : 'Guardar'}
          </Button>
        </div>
      </div>
    </div>
  )
}
