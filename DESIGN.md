# TicketLab — esquema de diseño

## Colores
| Uso | Valor |
|---|---|
| Principal | #6d28d9 |
| Principal hover | #5b21b6 |
| Principal suave | #ede9fe |
| Fondo página | #f7f5ff |
| Superficie | #ffffff |
| Texto | #1e1b2e |
| Texto secundario | #6b7280 |
| Borde | #e7e2f5 |
| Éxito | #047857 |
| Aviso | #b45309 |
| Peligro | #b91c1c |

Regla: texto siempre oscuro sobre claro; nunca blanco sobre blanco.
Tema claro forzado (`color-scheme: light`) para que los controles nativos no se pinten en negro.

## Tipografía
- Fuente: Inter, system-ui, sans-serif
- H1: 32px, extrabold, tracking ajustado
- H2: 20px, semibold
- Cuerpo: 16px
- Pequeño / metadatos: 14px, color secundario
- Etiquetas de formulario: 14px, semibold, encima del campo

## Forma y espacio
- Tarjetas: radio 16px, sombra suave, borde #e7e2f5, padding 20px
- Controles (input, select, botón): radio 12px, padding 12px 16px
- Píldoras de estado/prioridad: radio 999px, 12px bold
- Separación entre bloques: 16px; página: 40px arriba/abajo

## Componentes reutilizables
- `.card` — tarjeta
- `.input` — input y select de formulario (ancho completo dentro de su campo)
- `.label` — etiqueta visible encima del campo
- `.btn-primary` — acción principal morada
- `.btn-ghost` — acción secundaria blanca
- `.pill` — estado o prioridad

## Reglas UI/UX
- Selectores y botones siempre con `cursor-pointer`.
- Selectores de fila (estado) compactos, nunca ancho completo.
- Foco visible: borde principal + anillo morado suave.
- Etiquetas visibles, no solo placeholder.
- Nada de estilos sueltos: todo sale de los tokens de `tailwind.config.ts`,
  `src/lib/design.ts` y las clases de `src/app/globals.css`.

---

# Prompt para seguir mejorando TicketLab

Copia y pega esto en cualquier IA o úsalo como encargo:

> Eres mi compañero de desarrollo en TicketLab, un gestor de incidencias
> hecho con Next.js, React, TypeScript y Tailwind CSS.
>
> Respeta siempre este sistema de diseño, sin inventar estilos nuevos:
> - Colores: principal #6d28d9, hover #5b21b6, suave #ede9fe,
>   fondo #f7f5ff, superficie #ffffff, texto #1e1b2e,
>   secundario #6b7280, borde #e7e2f5, éxito #047857,
>   aviso #b45309, peligro #b91c1c.
> - Fuente Inter/system-ui. H1 32px, H2 20px, cuerpo 16px,
>   pequeño 14px. Etiquetas 14px semibold encima del campo.
> - Tarjetas radio 16px y padding 20px; controles radio 12px;
>   píldoras radio 999px.
> - Usa solo los componentes reutilizables `.card`, `.input`, `.label`,
>   `.btn-primary`, `.btn-ghost` y `.pill`. Si necesitas algo nuevo,
>   créalo como componente reutilizable y añádelo al sistema.
> - Selectores y botones con cursor-pointer. Selectores de fila
>   compactos, nunca ancho completo. Texto oscuro sobre claro siempre.
>   Tema claro forzado para controles nativos.
> - Foco visible en todo lo interactivo y etiquetas visibles en
>   formularios, no solo placeholder.
>
> Antes de entregarme nada, revisa tú mismo la UI como si fueras el
> usuario: crea una incidencia, cambia estados, entra con cada rol y
> comprueba en móvil y escritorio que no hay textos invisibles,
> controles deformados ni inconsistencias. Compila el proyecto y
> dime qué has comprobado. Nada de datos reales ni funciones que yo
> no pueda explicar en una entrevista.

## Base conocida
Sistema inspirado en Tailwind CSS v4 (roles de color: primary,
secondary/accent, error, surface, on-surface) con neutros tipo Linear.
Nada monocromático: morado principal, verde azulado de acento,
azul información, verde éxito, ámbar aviso y rojo peligro.
Estados: Abierta ámbar, En curso azul, Resuelta verde.
Prioridades: Alta rojo, Media ámbar, Baja verde azulado.
