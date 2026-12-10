export type DriveImage = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  thumbnailLink?: string;
  imageMediaMetadata?: { width?: number; height?: number };
};

// Lists the images in a Drive folder (not recursive).
export async function listFolderImages(token: string, folderId: string): Promise<DriveImage[]> {
  const out: DriveImage[] = [];
  let pageToken = "";
  do {
    const q = `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`;
    const params = new URLSearchParams({
      q,
      fields: "nextPageToken, files(id,name,mimeType,modifiedTime,thumbnailLink,imageMediaMetadata(width,height))",
      pageSize: "200",
      orderBy: "name",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Drive list: ${res.status} ${await res.text()}`);
    const j = (await res.json()) as { files: DriveImage[]; nextPageToken?: string };
    out.push(...j.files);
    pageToken = j.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

export async function downloadFile(token: string, id: string): Promise<ArrayBuffer> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive download ${id}: ${res.status}`);
  return res.arrayBuffer();
}

// Finds a folder by exact name in the account's Drive (first match, newest first).
export async function findFolderByName(token: string, name: string): Promise<string | null> {
  const q = `name = '${name.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const params = new URLSearchParams({ q, fields: "files(id,name)", orderBy: "modifiedTime desc", pageSize: "5" });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Drive search: ${res.status}`);
  const j = (await res.json()) as { files: { id: string }[] };
  return j.files[0]?.id ?? null;
}

// A web-friendly JPEG of an image (works for iPhone HEIC too), longest side `size` px.
// Falls back to the original file if Drive has no preview.
export async function downloadWebImage(
  token: string, f: DriveImage, size = 1600,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  if (f.thumbnailLink) {
    const url = f.thumbnailLink.replace(/=s\d+(-[a-z]+)?$/, `=s${size}`);
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    if (res.ok) return { body: await res.arrayBuffer(), contentType: res.headers.get("content-type") ?? "image/jpeg" };
  }
  return { body: await downloadFile(token, f.id), contentType: f.mimeType };
}
