/**
 * Identidad visual de VyM Desk — Atril Abierto con Líneas de Pauta (Edición S-140).
 * Usa las variables CSS del Design System para adaptarse automáticamente a todos los temas
 * (Cálido Claro/Oscuro, Contraste, OLED y Monocromo).
 */
export function AppLogo({ className = 'w-6 h-6', ...props }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden={props['aria-label'] ? undefined : 'true'}
      className={className}
      {...props}
    >
      <path
        d="M10 18C10 15.8 11.8 14 14 14H22C26.4 14 30 17.6 30 22V50C30 46.7 27.3 44 24 44H14C11.8 44 10 42.2 10 40V18Z"
        fill="var(--color-accent-muted-bg)"
        stroke="var(--color-accent)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M54 18C54 15.8 52.2 14 50 14H42C37.6 14 34 17.6 34 22V50C34 46.7 36.7 44 40 44H50C52.2 44 54 42.2 54 40V18Z"
        fill="var(--color-accent-muted-bg)"
        stroke="var(--color-accent)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Líneas editoriales — hoja izquierda */}
      <rect
        x="15.3"
        y="22.3"
        width="9.5"
        height="2.6"
        rx="1.3"
        fill="var(--color-accent)"
        fillOpacity="0.4"
      />
      <rect
        x="15.3"
        y="27.7"
        width="6.8"
        height="2.6"
        rx="1.3"
        fill="var(--color-accent)"
        fillOpacity="0.24"
      />
      {/* Líneas de pauta S-140 — hoja derecha (Tesoros, Maestros, Vida) */}
      <rect x="38.5" y="22.3" width="9.5" height="2.6" rx="1.3" fill="var(--color-teal)" />
      <rect x="38.5" y="27.7" width="10.2" height="2.6" rx="1.3" fill="var(--color-amber)" />
      <rect x="38.5" y="33.1" width="7.2" height="2.6" rx="1.3" fill="var(--color-rose)" />
      {/* Faceta superior y base del atril */}
      <path d="M32 7L36.5 13L32 19L27.5 13L32 7Z" fill="var(--color-amber)" />
      <path
        d="M22 54H42"
        stroke="var(--color-accent)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function AppWordmark({ className = 'text-xl' }) {
  return (
    <span className={`font-display font-semibold tracking-tight text-text1 ${className}`}>
      VyM <span className="text-accent">Desk</span>
    </span>
  )
}

export function AuthBrandHeader({ subtitle = 'Programa semanal y participantes' }) {
  return (
    <div className="text-center mb-7">
      <div className="w-12 h-12 rounded-2xl bg-accent-muted-bg border border-accent-muted-border flex items-center justify-center mx-auto mb-3 shadow-2xs">
        <AppLogo className="w-7 h-7" />
      </div>
      <h1 className="leading-tight">
        <AppWordmark className="text-2xl" />
      </h1>
      <div className="font-mono text-[11px] text-text3 tracking-wider uppercase mt-1.5">
        {subtitle}
      </div>
    </div>
  )
}
