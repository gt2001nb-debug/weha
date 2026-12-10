import { and, eq, notInArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { themePhotos, jobRuns } from "../db/schema";
import type { Store } from "../store";
import { googleAccessToken } from "../google/auth";
import { listFolderImages, downloadWebImage, findFolderByName } from "../google/drive";
import { putObject, deleteObject } from "../storage";

// Copies new/changed pictures from the store's Drive folder into object storage.
// Works in small batches (free hosting plans cap outside calls per request),
// and reports `remaining` so the scheduler calls it again until it is 0.
export async function syncThemes(db: Db, store: Store, batch = 15) {
  const { driveFolderId, driveFolderName } = store.settings.themes;
  if (!driveFolderId && !driveFolderName)
    return { found: 0, copied: 0, removed: 0, remaining: 0, note: "no Drive folder set" };
  const token = await googleAccessToken(db, store.id);
  const folderId = driveFolderId ?? (await findFolderByName(token, driveFolderName!));
  if (!folderId) return { found: 0, copied: 0, removed: 0, remaining: 0, note: `folder "${driveFolderName}" not found` };
  const files = await listFolderImages(token, folderId);

  const existing = await db.select().from(themePhotos).where(eq(themePhotos.storeId, store.id));
  const byId = new Map(existing.map((p) => [p.sourceId, p]));
  // VERSION changes when the copy format changes, so every picture is copied again.
  const VERSION = "web1600";
  const stamp = (f: { modifiedTime: string }) => `${f.modifiedTime}|${VERSION}`;
  const todo = files.filter((f) => byId.get(f.id)?.sourceModified !== stamp(f));
  const order = new Map(files.map((f, i) => [f.id, i]));

  let copied = 0;
  for (const f of todo.slice(0, batch)) {
    const img = await downloadWebImage(token, f);
    const key = `${store.slug}/themes/${f.id}.jpg`;
    const old = byId.get(f.id);
    await putObject(key, img.body, img.contentType);
    if (old && old.storageKey !== key) await deleteObject(old.storageKey).catch(() => {});
    const values = {
      storeId: store.id,
      sourceId: f.id,
      sourceModified: stamp(f),
      title: f.name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim(),
      storageKey: key,
      contentType: img.contentType,
      width: f.imageMediaMetadata?.width ?? null,
      height: f.imageMediaMetadata?.height ?? null,
      sortOrder: order.get(f.id) ?? 0,
      active: true,
      updatedAt: new Date(),
    };
    await db
      .insert(themePhotos)
      .values(values)
      .onConflictDoUpdate({ target: [themePhotos.storeId, themePhotos.sourceId], set: values });
    copied++;
  }

  // Pictures removed from the Drive folder: delete their copies and rows.
  const live = files.map((f) => f.id);
  const gone = existing.filter((p) => !order.has(p.sourceId));
  for (const p of gone.slice(0, batch)) await deleteObject(p.storageKey).catch(() => {});
  if (gone.length) {
    await db
      .delete(themePhotos)
      .where(
        live.length
          ? and(eq(themePhotos.storeId, store.id), notInArray(themePhotos.sourceId, live))
          : eq(themePhotos.storeId, store.id),
      );
  }

  // Keep Drive's name order for pictures that didn't change.
  for (const p of existing) {
    const i = order.get(p.sourceId);
    if (i !== undefined && p.sortOrder !== i && !todo.some((t) => t.id === p.sourceId))
      await db.update(themePhotos).set({ sortOrder: i }).where(eq(themePhotos.id, p.id));
  }

  const remaining = Math.max(0, todo.length - copied);
  const result = { found: files.length, copied, removed: gone.length, remaining };
  await db.insert(jobRuns).values({
    storeId: store.id,
    job: "sync-themes",
    status: "ok",
    detail: result,
    finishedAt: new Date(),
  });
  return result;
}
