// Nunca exponer passwordHash: solo estos campos de usuario.
const usuarioPublico = { select: { id: true, name: true, email: true, username: true, role: true } } as const;
export const ticketInclude = {
  creator: usuarioPublico,
  assignee: usuarioPublico,
  category: true,
  comments: { include: { author: usuarioPublico }, orderBy: { createdAt: "asc" } },
  activities: { include: { author: usuarioPublico }, orderBy: { createdAt: "asc" } },
  shipments: { include: { author: usuarioPublico }, orderBy: { createdAt: "asc" } },
} as const;
export const usuarioPublicoSelect = usuarioPublico;
