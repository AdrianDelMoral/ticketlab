# Auditoría visual TicketLab

Tokens semánticos oklch en `src/app/globals.css`: background, foreground, card, primary, primary-hover, primary-foreground, primary-soft, secondary, muted, muted-foreground, accent, info, success, warning, destructive, border y ring, con variantes soft, sombra de tarjeta y variante dark por `prefers-color-scheme`.

Escala tipográfica: display, h1, h2, h3, h4, body y caption. Movimiento: duration-fast/normal/slow y ease-out-expo aplicados a card, input, btn-primary y btn-ghost.

Componentes refactorizados: página completa sin clases de color hardcodeadas (violet/slate/white/red), usando tokens semánticos. Sin colores nuevos fuera del sistema.
