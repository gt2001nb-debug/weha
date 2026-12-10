import { defineConfig } from "drizzle-kit";

// Generates SQL migrations into ./drizzle; they are applied with
// `wrangler d1 migrations apply weha` (see package.json scripts).
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
});
