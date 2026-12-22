// Declaración mínima de createPortal: el proyecto no instala
// @types/react-dom y solo se usa esta función (panel del selector
// buscable en portal para que no lo recorte la tabla ni el popup).
declare module "react-dom" {
  import type { ReactNode } from "react";
  export function createPortal(
    children: ReactNode,
    container: Element | DocumentFragment,
    key?: string | null,
  ): ReactNode;
}
