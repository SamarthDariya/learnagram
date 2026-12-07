import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/*
 * Standard node-postgres driver (not a host-specific one), so moving from Neon to
 * RDS/Aurora is only a DATABASE_URL change. See CLAUDE.md → Portability rules.
 */

export type DB = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __db?: DB; __pool?: Pool };

export const isDbConfigured = () => !!process.env.DATABASE_URL;

/** Lazily created so builds and DB-less local dev don't need a database. */
export function getDb(): DB {
  if (globalForDb.__db) return globalForDb.__db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({
    connectionString: url,
    // serverless functions: keep the pool small and let idle connections go
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 10_000,
    // TLS comes from the connection string (e.g. ?sslmode=require) with full certificate verification.
  });
  const db = drizzle(pool, { schema });
  globalForDb.__pool = pool;
  globalForDb.__db = db;
  return db;
}
