import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { themePhotos } from "@/lib/db/schema";
import { storeForHost } from "@/lib/store";

// Theme pictures + page text for the store on this web address.
export async function GET(request: Request) {
  const db = getDb();
  const store = await storeForHost(db, request.headers.get("host"));
  if (!store) return Response.json({ error: "unknown store" }, { status: 404 });
  const photos = await db
    .select({
      id: themePhotos.id,
      title: themePhotos.title,
      key: themePhotos.storageKey,
      w: themePhotos.width,
      h: themePhotos.height,
      v: themePhotos.sourceModified,
    })
    .from(themePhotos)
    .where(and(eq(themePhotos.storeId, store.id), eq(themePhotos.active, true)))
    .orderBy(asc(themePhotos.sortOrder), asc(themePhotos.title));
  const s = store.settings;
  return Response.json(
    {
      store: { name: s.contact.displayName, phone: s.contact.phone, email: s.contact.email },
      branding: s.branding,
      title: s.themes.title,
      subtitle: s.themes.subtitle,
      photos: photos.map(({ v, ...p }) => ({ ...p, src: `/files/${p.key}?v=${encodeURIComponent(v)}` })),
    },
    { headers: { "cache-control": "public, max-age=300" } },
  );
}
