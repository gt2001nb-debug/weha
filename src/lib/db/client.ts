import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { getEnv } from "@/platform/env";
import * as schema from "./schema";

// A small client per request: Hyperdrive (Cloudflare) or the provider's pooler
// (Neon, Vercel) does the real pooling, so this works on any host.
export function getDb() {
  const url = getEnv().DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { max: 5, fetch_types: false, prepare: false });
  return drizzle(sql, { schema });
}
export type Db = ReturnType<typeof getDb>;
