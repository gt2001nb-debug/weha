import { AwsClient } from "aws4fetch";
import { getEnv } from "@/platform/env";

// File storage. On Cloudflare it uses the R2 binding (no keys). Anywhere else it
// uses any S3-compatible service (R2's S3 API, Amazon S3, Supabase Storage...)
// through the S3_* settings. App code only calls putObject/getObject/deleteObject.

function s3() {
  const e = getEnv();
  if (!e.S3_ENDPOINT || !e.S3_BUCKET || !e.S3_ACCESS_KEY_ID || !e.S3_SECRET_ACCESS_KEY)
    throw new Error("File storage is not configured (no R2 binding and no S3_* settings)");
  const aws = new AwsClient({
    accessKeyId: e.S3_ACCESS_KEY_ID,
    secretAccessKey: e.S3_SECRET_ACCESS_KEY,
    service: "s3",
    region: e.S3_REGION ?? "auto",
  });
  const base = `${e.S3_ENDPOINT.replace(/\/$/, "")}/${e.S3_BUCKET}`;
  const url = (key: string) => `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
  return { aws, url };
}

export async function putObject(key: string, body: ArrayBuffer | Uint8Array, contentType: string) {
  const r2 = getEnv().FILES;
  if (r2) {
    await r2.put(key, body, { httpMetadata: { contentType } });
    return;
  }
  const { aws, url } = s3();
  const res = await aws.fetch(url(key), { method: "PUT", body: body as BodyInit, headers: { "content-type": contentType } });
  if (!res.ok) throw new Error(`storage put ${key}: ${res.status} ${await res.text()}`);
}

export async function getObject(key: string): Promise<Response> {
  const r2 = getEnv().FILES;
  if (r2) {
    const obj = await r2.get(key);
    if (!obj) return new Response(null, { status: 404 });
    return new Response(obj.body as unknown as ReadableStream, {
      headers: { "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream" },
    });
  }
  const { aws, url } = s3();
  return aws.fetch(url(key), { method: "GET" });
}

export async function deleteObject(key: string) {
  const r2 = getEnv().FILES;
  if (r2) return r2.delete(key);
  const { aws, url } = s3();
  await aws.fetch(url(key), { method: "DELETE" });
}
