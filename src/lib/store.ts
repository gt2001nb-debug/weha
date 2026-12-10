import { eq } from "drizzle-orm";
import type { Db } from "./db/client";
import { stores, storeHosts } from "./db/schema";
import { StoreSettings } from "./settings";
import { getEnv } from "@/platform/env";

export type Store = { id: string; slug: string; name: string; settings: StoreSettings };

// Picks the store from the web address; falls back to DEFAULT_STORE (dev, test URLs).
export async function storeForHost(db: Db, host: string | null): Promise<Store | null> {
  const hostname = (host ?? "").split(":")[0].toLowerCase();
  let row = hostname
    ? (
        await db
          .select({ s: stores })
          .from(storeHosts)
          .innerJoin(stores, eq(stores.id, storeHosts.storeId))
          .where(eq(storeHosts.hostname, hostname))
          .limit(1)
      )[0]?.s
    : undefined;
  if (!row) {
    const slug = getEnv().DEFAULT_STORE;
    if (slug) row = (await db.select().from(stores).where(eq(stores.slug, slug)).limit(1))[0];
  }
  if (!row) return null;
  return { id: row.id, slug: row.slug, name: row.name, settings: StoreSettings.parse(row.settings) };
}
