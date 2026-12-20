// Estados de carga con el estilo brutalista editorial de TicketLab:
// bordes duros, radios pequeños, tokens semánticos y mono en etiquetas.
// Respetan prefers-reduced-motion (ver globals.css) y anuncian la carga
// a lectores de pantalla con role="status" / aria-busy.

export function Spinner({ className = "h-4 w-4", etiqueta }: { className?: string; etiqueta?: string }) {
  return (
    <span role="status" aria-label={etiqueta ?? "Cargando"} className="inline-flex shrink-0 items-center">
      <span aria-hidden="true" className={`spinner inline-block rounded-full border-2 border-current border-t-transparent ${className}`} />
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton block rounded-control ${className}`} />;
}

function Lineas({ anchos }: { anchos: string[] }) {
  return (
    <span className="grid gap-2">
      {anchos.map((a, i) => <Skeleton key={i} className={`h-4 ${a}`} />)}
    </span>
  );
}

// Misma forma que el dashboard real: 6 métricas, notificaciones,
// estadísticas y el listado limpio de averías (tabla compacta por
// defecto o tarjetas), sin historial ni comentarios de entrada.
export function DashboardSkeleton({ vista = "tabla" }: { vista?: "tabla" | "tarjetas" }) {
  return (
    <div aria-busy="true" aria-label="Cargando incidencias desde PostgreSQL">
      <p role="status" className="mt-6 flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
        <Spinner etiqueta="Cargando incidencias" /> Cargando incidencias desde PostgreSQL…
      </p>
      <section aria-hidden="true" className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {["Total", "Abiertas", "En curso", "Resueltas", "Altas sin resolver", "Fuera de SLA"].map((k) => (
          <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
            <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
            <Skeleton className="mt-1 h-10 w-14" />
          </div>
        ))}
      </section>
      <section aria-hidden="true" className="card mt-6 grid gap-3 p-5">
        <p className="font-mono text-caption uppercase tracking-widest text-primary">Notificaciones</p>
        <Lineas anchos={["w-3/4", "w-1/2", "w-2/3"]} />
      </section>
      <section aria-hidden="true" className="mt-6 grid gap-3 rounded-card p-3 ring-1 ring-border">
        <Skeleton className="h-11 w-full" />
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9 w-24 rounded-full" />)}
        </div>
      </section>
      {vista === "tabla" ? (
        <section aria-hidden="true" className="card mt-4 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0">
              <Skeleton className="h-4 w-10 shrink-0" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2 h-3 w-1/3" />
              </div>
              <Skeleton className="hidden h-7 w-20 shrink-0 rounded-full sm:block" />
              <Skeleton className="h-9 w-16 shrink-0" />
            </div>
          ))}
        </section>
      ) : (
        <section aria-hidden="true" className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <article key={i} className="card grid gap-3 p-5">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-3 w-2/3" />
              <div className="flex gap-2">
                <Skeleton className="h-7 w-20 rounded-full" />
                <Skeleton className="h-7 w-16 rounded-full" />
              </div>
              <Skeleton className="h-9 w-20" />
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

// Misma forma que la vista de detalle: cabecera, envíos, comentarios e histórico.
export function DetalleSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando incidencia desde PostgreSQL">
      <p role="status" className="mt-8 flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
        <Spinner etiqueta="Cargando incidencia" /> Cargando incidencia desde PostgreSQL…
      </p>
      <section aria-hidden="true" className="card mt-6 grid gap-4 p-6">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-12 w-4/5" />
        <Skeleton className="h-5 w-3/5" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-32 rounded-full" />
          <Skeleton className="h-7 w-28 rounded-full" />
        </div>
        <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}><Skeleton className="h-3 w-24" /><Skeleton className="mt-2 h-5 w-36" /></div>
          ))}
        </div>
      </section>
      <section aria-hidden="true" className="card mt-6 grid gap-3 p-6">
        <p className="font-mono text-caption uppercase tracking-widest text-primary">SLA · 48 horas</p>
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-3 w-full" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i}><Skeleton className="h-3 w-24" /><Skeleton className="mt-2 h-5 w-28" /></div>
          ))}
        </div>
      </section>
      {["Envíos de equipos", "Comentarios", "Histórico de la incidencia"].map((titulo) => (
        <section key={titulo} aria-hidden="true" className="card mt-6 grid gap-3 p-6">
          <p className="font-mono text-caption uppercase tracking-widest text-primary">{titulo}</p>
          <Lineas anchos={["w-full", "w-5/6", "w-2/3"]} />
        </section>
      ))}
    </div>
  );
}

// Misma forma que el panel de coordinación: totales del equipo y
// tarjetas por agente, para que no salte al llegar PostgreSQL.
export function CoordinacionSkeleton({ vista = "tabla" }: { vista?: "tabla" | "tarjetas" }) {
  return (
    <div aria-busy="true" aria-label="Cargando panel de coordinación desde PostgreSQL">
      <p role="status" className="mt-6 flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
        <Spinner etiqueta="Cargando agentes" /> Cargando agentes desde PostgreSQL…
      </p>
      <section aria-hidden="true" className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {["Gestiones", "Activas", "Resueltas", "Fuera de SLA", "Sin asignar", "Tiempo medio"].map((k) => (
          <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
            <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
            <Skeleton className="mt-1 h-10 w-14" />
          </div>
        ))}
      </section>
      {vista === "tabla" ? (
        <section aria-hidden="true" className="card mt-6 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0">
              <Skeleton className="h-4 w-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="mt-2 h-3 w-1/4" />
              </div>
              <Skeleton className="hidden h-4 w-12 shrink-0 sm:block" />
              <Skeleton className="h-9 w-16 shrink-0" />
            </div>
          ))}
        </section>
      ) : (
        <section aria-hidden="true" className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <article key={i} className="card grid gap-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-7 w-24 rounded-full" />
              </div>
              <Lineas anchos={["w-full", "w-5/6", "w-2/3"]} />
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

// Misma forma que la pantalla de acceso real: hero izquierdo con titular
// y formulario derecho con usuario, contraseña, Entrar, GitHub y tarjetas
// demo. Es el skeleton de la raíz: al recargar sin sesión nunca debe verse
// el del dashboard logado.
export function AccesoSkeleton() {
  return (
    <main aria-busy="true" aria-label="Cargando pantalla de acceso" className="relative min-h-screen overflow-hidden px-5 py-10 lg:px-16">
      <div aria-hidden="true" className="hero-noise pointer-events-none absolute inset-0 opacity-60" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-6 select-none font-display text-[22rem] leading-none text-primary/15">T</div>
      <p role="status" className="sr-only">Cargando pantalla de acceso…</p>
      <div aria-hidden="true" className="relative grid gap-10 lg:grid-cols-12">
        <section className="lg:col-span-5 lg:col-start-2 lg:pt-24">
          <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
          <Skeleton className="mt-6 h-20 w-4/5 lg:h-28" />
          <div className="mt-8 grid max-w-md gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/5" />
          </div>
          <Skeleton className="mt-10 h-4 w-72 max-w-full" />
        </section>
        <section className="lg:col-span-5 lg:col-start-8 lg:translate-y-16">
          <div className="card grid gap-4 border p-6">
            <div>
              <p className="label font-mono uppercase">01 Usuario</p>
              <Skeleton className="h-11 w-full" />
            </div>
            <div>
              <p className="label font-mono uppercase">02 Contraseña</p>
              <Skeleton className="h-11 w-full" />
            </div>
            <Skeleton className="h-11 w-full" />
          </div>
          <Skeleton className="mt-4 h-11 w-full" />
          <div className="mt-4 grid gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card border p-4">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="mt-2 h-3 w-44" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

// Forma del aviso «Inicia sesión» de detalle y coordinación cuando no hay
// sesión: etiqueta, titular, texto y botón, sin fingir la plantilla logada.
export function SesionRequeridaSkeleton({ ancho = "max-w-3xl" }: { ancho?: string }) {
  return (
    <main aria-busy="true" aria-label="Cargando sesión" className={`mx-auto ${ancho} px-5 py-16`}>
      <p role="status" className="sr-only">Cargando sesión…</p>
      <div aria-hidden="true">
        <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
        <Skeleton className="mt-4 h-14 w-80 max-w-full" />
        <Skeleton className="mt-4 h-4 w-64 max-w-full" />
        <Skeleton className="mt-6 h-11 w-48" />
      </div>
    </main>
  );
}

// Misma forma que /llamadas: 4 métricas, formulario de registro,
// desglose por tipificación y tarjetas de llamada, para que el
// layout no salte cuando llegan los datos de PostgreSQL.
export function LlamadasSkeleton({ vista = "tabla" }: { vista?: "tabla" | "tarjetas" }) {
  return (
    <div aria-busy="true" aria-label="Cargando registro de llamadas desde PostgreSQL">
      <p role="status" className="mt-6 flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
        <Spinner etiqueta="Cargando llamadas" /> Cargando llamadas desde PostgreSQL…
      </p>
      <section aria-hidden="true" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {["Total registradas", "Resueltas en llamada", "Rellamadas pendientes", "Duración media"].map((k) => (
          <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
            <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
            <Skeleton className="mt-1 h-10 w-14" />
          </div>
        ))}
      </section>
      <section aria-hidden="true" className="card mt-6 grid gap-4 p-5 sm:grid-cols-2">
        <p className="font-mono text-caption uppercase tracking-widest text-primary sm:col-span-2">Registrar llamada</p>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i}><Skeleton className="h-3 w-28" /><Skeleton className="mt-2 h-11 w-full" /></div>
        ))}
        <div className="sm:col-span-2"><Skeleton className="h-3 w-40" /><Skeleton className="mt-2 h-24 w-full" /></div>
        <Skeleton className="h-11 w-full sm:col-span-2" />
      </section>
      <section aria-hidden="true" className="card mt-6 grid gap-3 p-5">
        <p className="font-mono text-caption uppercase tracking-widest text-primary">Desglose por tipificación</p>
        <Lineas anchos={["w-full", "w-5/6", "w-2/3", "w-1/2"]} />
      </section>
      {[0, 1].map((i) => (
        <section key={i} aria-hidden="true" className="card mt-4 grid gap-3 p-5">
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-7 w-28 rounded-full" />
            <Skeleton className="h-7 w-36 rounded-full" />
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
          <Lineas anchos={["w-full", "w-3/4"]} />
        </section>
      ))}
    </div>
  );
}
