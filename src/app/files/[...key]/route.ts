import { getObject } from "@/lib/storage";

// Serves public store files (theme pictures) from object storage.
// Only the themes folder is public; booking files are never served here.
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const path = key.join("/");
  if (key.length !== 3 || key[1] !== "themes" || path.includes(".."))
    return new Response("Not found", { status: 404 });
  const res = await getObject(path);
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    headers: {
      "content-type": res.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "public, max-age=86400",
    },
  });
}
