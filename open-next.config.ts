// Cloudflare adapter settings. No incremental cache (no ISR used), so no
// extra Cloudflare storage is needed to run the site.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
