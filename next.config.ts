import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;

// Lets `next dev` read Cloudflare settings locally. Harmless on other hosts.
if (process.env.NODE_ENV === "development" && !process.env.NO_CF_DEV) {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
