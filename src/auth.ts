import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import bcrypt from "bcryptjs";
import { getPrisma } from "@/lib/prisma";
export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  providers: [GitHub, Credentials({
    credentials: { username: {}, password: {} },
    async authorize(credentials) {
      const username = String(credentials?.username ?? "").trim().toLowerCase(); const password = String(credentials?.password ?? "");
      if (!username || !password) return null;
      const prisma = await getPrisma();
      const user = await prisma.user.findFirst({ where: { OR: [{ username }, { email: username }] } });
      if (!user?.passwordHash) return null;
      const ok = await bcrypt.compare(password, user.passwordHash);
      return ok ? { id: user.id, name: user.name, email: user.email, role: user.role } : null;
    },
  })],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "github") {
        const login = String((profile as {login?:string})?.login ?? "");
        const email = String(user.email ?? "");
        return login === "AdrianDelMoral" || email.toLowerCase().startsWith("ifullstart@");
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user) {
        if (account?.provider === "github") {
          // El admin también necesita fila en PostgreSQL para ser creador/autor (FK).
          const email = String(user.email ?? "admin@ticketlab.local").toLowerCase();
          const prisma = await getPrisma();
          const admin = await prisma.user.upsert({
            where: { email },
            update: { name: user.name ?? "Adrián", role: "ADMIN" },
            create: { name: user.name ?? "Adrián", email, role: "ADMIN" },
          });
          token.id = admin.id; token.role = "ADMIN";
        } else { token.id = user.id; token.role = (user as {role?:string}).role; }
      }
      return token;
    },
    session({ session, token }) { if (session.user) { session.user.id = String(token.id ?? ""); (session.user as {role?:string}).role = String(token.role ?? "CLIENTE"); } return session; },
  },
});
