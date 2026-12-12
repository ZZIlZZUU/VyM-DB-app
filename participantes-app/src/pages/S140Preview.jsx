// src/pages/S140Preview.jsx — Página de vista previa e impresión aislada del formulario S-140
import { useState, useEffect, useRef, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Printer,
  FileDown,
  Loader2,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react'
import S140Vista from '../components/S140Vista'
import S140PlantillaMenu from '../components/S140PlantillaMenu'
import { supabase } from '../lib/supabase'
import { buildDatosDesdeSupabase, generarYDescargarS140 } from '../lib/generarS140'
import { Button } from '../components/ui/Button'
import { Sheet } from '../components/ui/Sheet'
import { useConfiguracion } from '../hooks/useConfiguracion'
import {
  DEFAULT_S140_PLANTILLA,
  S140_PALETAS,
  normalizarPlantillaS140,
  resolverSemanasPorPagina,
  sonPlantillasIguales,
} from '../lib/s140PlantillaConfig'
import {
  enriquecerSemanasConEpub,
  enriquecerSemanasConAsambleas,
} from '../lib/s140EpubEnricher'

export default function S140Preview() {
  const location = useLocation()
  const navigate = useNavigate()
  const { config, saving: savingConfig, guardarPlantillaS140 } = useConfiguracion()

  const [semanas, setSemanas] = useState(() => location.state?.semanas || [])
  const [semanasEnriquecidas, setSemanasEnriquecidas] = useState(null)
  const [congregacion, setCongregacion] = useState(
    () => location.state?.congregacion || ''
  )
  const [loading, setLoading] = useState(!location.state?.semanas?.length)
  const [generatingDocx, setGeneratingDocx] = useState(false)
  const [menuWordOpen, setMenuWordOpen] = useState(false)
  const menuWordRef = useRef(null)

  // Estado del menú de personalización de plantilla S-140
  const [menuPlantillaOpen, setMenuPlantillaOpen] = useState(false)
  const [plantilla, setPlantilla] = useState(() =>
    normalizarPlantillaS140(
      location.state?.config?.s140Plantilla || config?.s140Plantilla
    )
  )
  const userModifiedPlantillaRef = useRef(false)
  const [saveStatus, setSaveStatus] = useState(null)
  const [epubStatus, setEpubStatus] = useState({ loading: false, stats: null })
  const hydratedKeyRef = useRef('')
  const hydratedAsambleaKeyRef = useRef('')

  const [isLargeScreen, setIsLargeScreen] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }
    const mql = window.matchMedia('(min-width: 1024px)')
    const onChange = e => setIsLargeScreen(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  // Sincronizar con la configuración cargada desde Supabase si el usuario aún no editó localmente
  useEffect(() => {
    if (!userModifiedPlantillaRef.current && config?.s140Plantilla) {
      setPlantilla(normalizarPlantillaS140(config.s140Plantilla))
    }
  }, [config?.s140Plantilla])

  // Carga de respaldo si se entra directamente por URL o tras recargar la página
  useEffect(() => {
    if (semanas.length > 0) return

    async function cargarDatosDesdeSupabase() {
      try {
        setLoading(true)
        const [semRes, parRes, asigRes, perRes, cfgRes, evtRes] = await Promise.all([
          supabase.from('programa_semanas').select('*').order('fecha_inicio', { ascending: true }),
          supabase.from('programa_partes').select('*').order('numero_parte', { ascending: true }),
          supabase.from('programa_asignaciones').select('*'),
          supabase.from('personas').select('*'),
          supabase.from('configuracion').select('*'),
          supabase.from('eventos_reunion').select('*'),
        ])

        const semData = semRes.data || []
        const parData = parRes.data || []
        const asigData = asigRes.data || []
        const perData = perRes.data || []
        const cfgData = cfgRes.data || []
        const evtData = evtRes?.data || []

        const nombreCfg =
          cfgData.find(c => c.clave === 'nombre_congregacion')?.valor ||
          'Congregación del Recreo'
        setCongregacion(nombreCfg)

        if (semData.length > 0) {
          const semanasNorm = buildDatosDesdeSupabase(
            semData,
            parData,
            asigData,
            perData,
            evtData,
            config
          )
          setSemanas(semanasNorm)
        }
      } catch (err) {
        console.error('[S140Preview] Error cargando datos:', err)
      } finally {
        setLoading(false)
      }
    }

    cargarDatosDesdeSupabase()
  }, [semanas.length, config])

  // Hidratación automática bajo demanda desde EPUBs en Storage cuando se activan Imágenes o Densidad Media/Densa
  useEffect(() => {
    const requiereEnriquecimiento =
      plantilla.mostrarImagenesEpub || plantilla.densidad !== 'baja'
    if (!requiereEnriquecimiento || semanas.length === 0) return

    const claveSemanas = semanas.map(s => `${s.id || s.fecha_inicio}:${s.epub_filename || ''}`).join('|')
    if (hydratedKeyRef.current === claveSemanas) return

    let cancelled = false
    async function hidratar() {
      setEpubStatus(prev => ({ ...prev, loading: true }))
      try {
        const base = semanasEnriquecidas || semanas
        const { semanasEnriquecidas: nuevas, stats } = await enriquecerSemanasConEpub({
          semanas: base,
          supabaseClient: supabase,
        })
        if (!cancelled) {
          hydratedKeyRef.current = claveSemanas
          setSemanasEnriquecidas(nuevas)
          setEpubStatus({ loading: false, stats })
        }
      } catch (err) {
        console.warn('[S140Preview] Error hidratando desde EPUB:', err)
        if (!cancelled) {
          setEpubStatus(prev => ({ ...prev, loading: false }))
        }
      }
    }

    hidratar()
    return () => {
      cancelled = true
    }
  }, [
    plantilla.mostrarImagenesEpub,
    plantilla.densidad,
    semanas,
    semanasEnriquecidas,
  ])

  // Hidratación automática de ilustraciones de semanas de asamblea desde Supabase Storage
  useEffect(() => {
    if (plantilla.mostrarImagenAsamblea === false || semanas.length === 0) return

    const base = semanasEnriquecidas || semanas
    const asambleasPendientes = base.filter(
      s =>
        s?.esAsamblea &&
        s.asamblea &&
        !s.asamblea.imagen?.dataUrl &&
        (s.asamblea.imagen_storage_path || s.asamblea.imagen_url)
    )
    if (asambleasPendientes.length === 0) return

    const claveAsamb = asambleasPendientes
      .map(s => `${s.id || s.fecha_inicio}:${s.asamblea.imagen_storage_path || s.asamblea.imagen_url}`)
      .join('|')
    if (hydratedAsambleaKeyRef.current === claveAsamb) return

    let cancelled = false
    async function hidratarAsambleas() {
      try {
        const { semanasEnriquecidas: nuevas } = await enriquecerSemanasConAsambleas({
          semanas: base,
          supabaseClient: supabase,
        })
        if (!cancelled) {
          hydratedAsambleaKeyRef.current = claveAsamb
          setSemanasEnriquecidas(nuevas)
        }
      } catch (err) {
        console.warn('[S140Preview] Error hidratando imágenes de asamblea:', err)
      }
    }

    hidratarAsambleas()
    return () => {
      cancelled = true
    }
  }, [plantilla.mostrarImagenAsamblea, semanas, semanasEnriquecidas])

  const semanasMostradas = semanasEnriquecidas || semanas

  async function handleUploadLocalEpub(file) {
    if (!file || semanasMostradas.length === 0) return
    setEpubStatus(prev => ({ ...prev, loading: true }))
    try {
      const { semanasEnriquecidas: nuevas, stats } = await enriquecerSemanasConEpub({
        semanas: semanasMostradas,
        archivoLocal: file,
      })
      setSemanasEnriquecidas(nuevas)
      setEpubStatus({ loading: false, stats })
      hydratedKeyRef.current = semanas
        .map(s => `${s.id || s.fecha_inicio}:${s.epub_filename || ''}`)
        .join('|')
    } catch (err) {
      console.error('[S140Preview] Error procesando EPUB local:', err)
      setEpubStatus(prev => ({ ...prev, loading: false }))
      setSaveStatus({
        type: 'error',
        text: 'No se pudo leer el archivo EPUB seleccionado.',
      })
    }
  }

  function handleChangePlantilla(nueva) {
    userModifiedPlantillaRef.current = true
    setSaveStatus(null)
    setPlantilla(normalizarPlantillaS140(nueva))
  }

  function handleResetPlantilla() {
    userModifiedPlantillaRef.current = true
    setSaveStatus(null)
    setPlantilla(normalizarPlantillaS140(DEFAULT_S140_PLANTILLA))
  }

  async function handleSavePlantilla() {
    setSaveStatus(null)
    const res = await guardarPlantillaS140(plantilla)
    if (res.ok) {
      userModifiedPlantillaRef.current = false
      setSaveStatus({
        type: 'success',
        text: 'Plantilla guardada para toda la congregación.',
      })
    } else {
      const msg = res.error?.message || ''
      const esPermiso = /policy|permission|rls|row-level|42501/i.test(msg)
      setSaveStatus({
        type: 'error',
        text: esPermiso
          ? 'Solo los administradores pueden guardar para toda la congregación. Puedes seguir imprimiendo o descargando Word con tus ajustes.'
          : `No se pudo guardar en Supabase: ${msg || 'Error desconocido'}`,
      })
    }
  }

  function handlePrint() {
    const primerSemana = semanasMostradas[0]?.fecha ? `${semanasMostradas[0].fecha}` : ''
    const prevTitle = document.title
    document.title = `S-140 ${congregacion || ''} ${primerSemana}`.trim()

    // Evitar que el modo oscuro contamine el diálogo y lienzo de impresión de Windows/Chromium
    const isDark = document.documentElement.classList.contains('dark')
    if (isDark) {
      document.documentElement.classList.remove('dark')
    }

    window.print()

    setTimeout(() => {
      document.title = prevTitle
      if (isDark) {
        document.documentElement.classList.add('dark')
      }
    }, 1000)
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuWordRef.current && !menuWordRef.current.contains(e.target)) {
        setMenuWordOpen(false)
      }
    }
    if (menuWordOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [menuWordOpen])

  async function handleDescargarWord(modo = 'auto') {
    try {
      setGeneratingDocx(true)
      setMenuWordOpen(false)
      await generarYDescargarS140({
        congregacion,
        semanas: semanasMostradas,
        config,
        modo,
        plantilla,
      })
    } catch (err) {
      console.error('[S140Preview] Error al generar Word:', err)
    } finally {
      setGeneratingDocx(false)
    }
  }

  const porPagina = resolverSemanasPorPagina(plantilla)
  const totalPaginas = Math.ceil(semanasMostradas.length / porPagina)
  const hasChanges = useMemo(
    () => !sonPlantillasIguales(plantilla, config?.s140Plantilla || DEFAULT_S140_PLANTILLA),
    [plantilla, config?.s140Plantilla]
  )

  const resumenBadgePlantilla = useMemo(() => {
    const pal = S140_PALETAS[plantilla.paletaId]?.label?.split(' ')[0] || 'Actual'
    const dens =
      plantilla.densidad === 'media'
        ? 'Media'
        : plantilla.densidad === 'densa'
        ? 'Densa'
        : 'Baja'
    return plantilla.mostrarImagenesEpub ? `${pal} · ${dens} · Img` : `${pal} · ${dens}`
  }, [plantilla])

  const menuProps = {
    plantilla,
    onChange: handleChangePlantilla,
    onReset: handleResetPlantilla,
    onSave: handleSavePlantilla,
    saving: savingConfig,
    hasChanges,
    saveStatus,
    epubStatus,
    onUploadLocalEpub: handleUploadLocalEpub,
    onClose: () => setMenuPlantillaOpen(false),
  }

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col selection:bg-emerald-500/20 print:block print:bg-white print:text-black print:min-h-0">
      {/* ── BARRA SUPERIOR DE HERRAMIENTAS (Solo visible en pantalla) ── */}
      <header className="sticky top-0 z-50 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 py-3 shadow-xs print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              icon={ArrowLeft}
              onClick={() => navigate('/programa')}
            >
              Volver al Programa
            </Button>
            <div>
              <h1 className="text-sm font-semibold text-text1 leading-tight flex items-center gap-2 flex-wrap">
                <span>Vista Previa S-140</span>
                <span className="text-xs font-normal text-text3 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800">
                  {semanasMostradas.length}{' '}
                  {semanasMostradas.length === 1 ? 'semana' : 'semanas'} · {totalPaginas}{' '}
                  {totalPaginas === 1 ? 'página' : 'páginas'}
                </span>
              </h1>
              <p className="text-[11px] text-text3">
                {congregacion || 'Congregación'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
            <Button
              variant={menuPlantillaOpen ? 'accent' : 'outline'}
              size="sm"
              icon={SlidersHorizontal}
              onClick={() => setMenuPlantillaOpen(prev => !prev)}
              title="Personalizar colores, imágenes y densidad de la plantilla S-140"
            >
              <span>Personalizar</span>
              <span
                className={`hidden md:inline-block text-[10px] px-1.5 py-0.5 rounded-md font-mono ${
                  menuPlantillaOpen
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-text3'
                }`}
              >
                {resumenBadgePlantilla}
              </span>
            </Button>

            <div className="relative inline-flex items-center rounded-xl" ref={menuWordRef}>
              <Button
                variant="outline"
                size="sm"
                icon={FileDown}
                loading={generatingDocx}
                onClick={() => handleDescargarWord('auto')}
                className="rounded-r-none border-r-0"
                title="Descargar versión editable en Word (Formato dinámico)"
              >
                Descargar Word (.docx)
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={generatingDocx}
                onClick={() => setMenuWordOpen(prev => !prev)}
                className="rounded-l-none px-2"
                title="Opciones de descarga de Word"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </Button>

              {menuWordOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-1.5 z-50 animate-fade-in">
                  <button
                    type="button"
                    onClick={() => handleDescargarWord('auto')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg text-left text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">Formato dinámico</span>
                      <span className="text-[10px] text-zinc-500 font-normal">
                        Nativo, aplica ajustes de plantilla
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDescargarWord('clasico')}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium rounded-lg text-left text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer mt-0.5"
                  >
                    <FileDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <div className="flex flex-col">
                      <span className="font-medium text-[11px]">Plantilla clásica (Respaldo)</span>
                      <span className="text-[9.5px] text-zinc-500 font-normal">Plantilla fija de 9 semanas</span>
                    </div>
                  </button>
                </div>
              )}
            </div>

            <Button
              variant="accent"
              size="sm"
              icon={Printer}
              disabled={loading || semanasMostradas.length === 0}
              onClick={handlePrint}
              title="Abrir diálogo de impresión o guardar como PDF"
            >
              Generar PDF / Imprimir
            </Button>
          </div>
        </div>
      </header>

      {/* ── ÁREA PRINCIPAL: PANEL LATERAL + CONTENEDOR DE PÁGINAS S-140 ── */}
      <div className="flex-1 flex items-stretch min-w-0 print:block">
        {menuPlantillaOpen && isLargeScreen && (
          <aside className="w-80 shrink-0 border-r border-border bg-surface sticky top-[57px] h-[calc(100vh-57px)] z-30 print:hidden">
            <S140PlantillaMenu {...menuProps} />
          </aside>
        )}

        <main className="flex-1 min-w-0 overflow-x-auto s140-contenedor-pantalla print:p-0 print:bg-white print:overflow-visible">
          {loading ? (
            <div className="py-24 text-center flex flex-col items-center justify-center gap-3 text-text3">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <p className="text-xs font-medium">Preparando vista previa del S-140...</p>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto print:max-w-none print:m-0 print:p-0">
              <S140Vista
                semanas={semanasMostradas}
                nombreCongregacion={congregacion || config?.nombreCongregacion}
                config={config}
                plantilla={plantilla}
              />
            </div>
          )}
        </main>
      </div>

      {/* ── SHEET MÓVIL / TABLET PARA PERSONALIZAR PLANTILLA ── */}
      {!isLargeScreen && (
        <div className="print:hidden">
          <Sheet
            isOpen={menuPlantillaOpen}
            onClose={() => setMenuPlantillaOpen(false)}
            title="Personalizar plantilla S-140"
            description="Colores de cabeceras, imágenes del programa y densidad."
            width="sm"
          >
            <div className="-mx-5 -my-4">
              <S140PlantillaMenu {...menuProps} showHeader={false} />
            </div>
          </Sheet>
        </div>
      )}
    </div>
  )
}
