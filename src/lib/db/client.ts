import { drizzle } from "drizzle-orm/d1";
import { getEnv } from "@/platform/env";
import * as schema from "./schema";

// Cloudflare D1 (SQLite). All queries go through Drizzle, so moving to another
// SQLite host (Turso/libSQL) or to Postgres means changing this file and the
// column helpers in schema.ts, not the app code.
export function getDb() {
  const d1 = getEnv().DB;
  if (!d1) throw new Error("Database binding DB is not available");
  return drizzle(d1, { schema });
}
export type Db = ReturnType<typeof getDb>;
