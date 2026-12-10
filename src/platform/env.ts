// The ONLY place that knows which host we run on.
// On Cloudflare, secrets and bindings come from the Worker env; anywhere else
// (Vercel, Node, local dev) they come from process.env. Nothing else in the
// app may import from "@opennextjs/cloudflare".
import { getCloudflareContext } from "@opennextjs/cloudflare";

export type AppEnv = {
  DATABASE_URL: string; // Postgres connection string (Hyperdrive on Cloudflare)
  DEFAULT_STORE?: string; // store slug used when the hostname is unknown (dev/test)
  JOB_SECRET?: string; // shared secret for /api/jobs/* (scheduler calls)
  // S3-compatible object storage (R2, S3, Supabase Storage...)
  S3_ENDPOINT?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  S3_REGION?: string;
  // Google OAuth (refresh token for the store's Google account)
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
};

type HyperdriveLike = { connectionString: string };

export function getEnv(): AppEnv {
  let cf: Record<string, unknown> = {};
  try {
    cf = getCloudflareContext().env as unknown as Record<string, unknown>;
  } catch {
    // not running on Cloudflare
  }
  const pick = (k: string) =>
    (typeof cf[k] === "string" ? (cf[k] as string) : undefined) ?? process.env[k];
  const hyper = cf.HYPERDRIVE as HyperdriveLike | undefined;
  return {
    DATABASE_URL: hyper?.connectionString ?? pick("DATABASE_URL") ?? "",
    DEFAULT_STORE: pick("DEFAULT_STORE"),
    JOB_SECRET: pick("JOB_SECRET"),
    S3_ENDPOINT: pick("S3_ENDPOINT"),
    S3_BUCKET: pick("S3_BUCKET"),
    S3_ACCESS_KEY_ID: pick("S3_ACCESS_KEY_ID"),
    S3_SECRET_ACCESS_KEY: pick("S3_SECRET_ACCESS_KEY"),
    S3_REGION: pick("S3_REGION") ?? "auto",
    GOOGLE_CLIENT_ID: pick("GOOGLE_CLIENT_ID"),
    GOOGLE_CLIENT_SECRET: pick("GOOGLE_CLIENT_SECRET"),
    GOOGLE_REFRESH_TOKEN: pick("GOOGLE_REFRESH_TOKEN"),
  };
}
