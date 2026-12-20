export const hasDatabase = Boolean(process.env.DATABASE_URL);
export async function getPrisma(){
  const { PrismaClient } = await import("@prisma/client");
  const g = globalThis as unknown as { prisma?: InstanceType<typeof PrismaClient> };
  g.prisma ??= new PrismaClient();
  return g.prisma;
}
