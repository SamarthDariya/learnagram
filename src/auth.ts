import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { getDb, isDbConfigured } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";

/*
 * Auth.js runs inside our own app (no hosted auth service), so it moves to AWS unchanged.
 * Config comes only from env: AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET
 * (+ AUTH_TRUST_HOST=true when self-hosting behind a load balancer).
 */

export const isAuthConfigured = () =>
  !!(process.env.AUTH_SECRET && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && isDbConfigured());

declare module "next-auth" {
  interface Session {
    user: { id: string; name?: string | null; email?: string | null; image?: string | null };
  }
}

// Lazy config: the database is only touched when an auth request actually happens.
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter: isDbConfigured()
    ? DrizzleAdapter(getDb(), {
        usersTable: users,
        accountsTable: accounts,
        sessionsTable: sessions,
        verificationTokensTable: verificationTokens,
      })
    : undefined,
  providers: [Google],
  // JWT sessions: no DB lookup per request; users/accounts are still stored in Postgres.
  session: { strategy: "jwt" },
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
}));
