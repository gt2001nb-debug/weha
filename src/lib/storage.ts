import { AwsClient } from "aws4fetch";
import { getEnv } from "@/platform/env";

// S3-compatible object storage. Works with Cloudflare R2, Amazon S3,
// Supabase Storage or any S3 API by changing S3_* settings only.
function client() {
  const e = getEnv();
  if (!e.S3_ENDPOINT || !e.S3_BUCKET || !e.S3_ACCESS_KEY_ID || !e.S3_SECRET_ACCESS_KEY)
    throw new Error("Object storage (S3_*) is not configured");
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
  const { aws, url } = client();
  const res = await aws.fetch(url(key), {
    method: "PUT",
    body: body as BodyInit,
    headers: { "content-type": contentType },
  });
  if (!res.ok) throw new Error(`storage put ${key}: ${res.status} ${await res.text()}`);
}

export async function getObject(key: string): Promise<Response> {
  const { aws, url } = client();
  return aws.fetch(url(key), { method: "GET" });
}

export async function deleteObject(key: string) {
  const { aws, url } = client();
  await aws.fetch(url(key), { method: "DELETE" });
}
