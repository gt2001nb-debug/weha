export type DriveImage = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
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
      fields: "nextPageToken, files(id,name,mimeType,modifiedTime,imageMediaMetadata(width,height))",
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
