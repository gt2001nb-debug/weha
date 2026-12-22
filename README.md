# Angel Land West Hartford: party booking (portable rebuild)

Replaces the WeHa Google Apps Script apps, one at a time. Live address (planned):
`westhartford.angellandstc.com`. The Apps Scripts stay on as fallback until each
replacement has run cleanly.

## Stack (portable by design)
- **Next.js + TypeScript**: runs on Cloudflare (OpenNext adapter) today; Vercel or Node later with no code change.
- **Cloudflare D1** (SQLite) with **Drizzle**: `src/lib/db/schema.ts`, migrations in `drizzle/`. Tom chose D1 over Postgres on 2026-12-10 (no second account). Moving later = change `src/lib/db/client.ts` and the column helpers.
- **Files**: any S3-compatible storage (Cloudflare R2 now) via `src/lib/storage.ts`.
- **Jobs**: plain `POST /api/jobs/*` endpoints with a `Bearer JOB_SECRET`; any scheduler can call them.
- **Host-specific code** lives only in `src/platform/env.ts` and `cloudflare/worker.ts`.
- **Per-store settings** (prices, slots, colors, texts) live in the database (`stores.settings`, schema in `src/lib/settings.ts`). The store is picked by hostname (`store_hosts`).

Built for Cloudflare's free plan: pages are pre-built, server routes do little CPU work, heavy work (PDFs) runs on the device, jobs run in small batches.

## What's built
- Step 1 foundation: schema, store settings, WeHa seed.
- Step 2 Party Themes gallery: `/themes` (pictures synced nightly from the store's Drive folder to storage).
- Membership pass (TEST), `/membership` sign-up (Stripe Checkout inside the page, subscription), `/membership/pass` QR page with a manage/cancel link, `/staff/membership` desk check and list of passes. Customer pages live on westhartford.angellandstc.com and staff pages on alwh.angellandstc.com (`sites` in the settings). Stripe is the source of truth. Price, tax and how often it charges (`interval`: day while testing, month later) are under `membership` in `scripts/seed-weha.ts`. It refuses a live Stripe key until `allowLive` is true.

## Commands
```
npm run dev                 # local (uses local D1 via wrangler)
npm run db:generate         # new migration after schema changes
npm run db:migrate:local    # apply migrations to local D1 (db:migrate:remote for live)
npm run db:seed:local       # create/update the WeHa store (db:seed:remote for live)
npm run cf:preview          # build for Cloudflare and run locally
npm run cf:deploy           # deploy to Cloudflare
```
Secrets are never committed; see `.env.example` and the list in `wrangler.jsonc`.

## Cloudflare Workers Builds (auto-deploy on every push to main)
- Build command: `npx opennextjs-cloudflare build`
- Deploy command: `npm run cf:ci-deploy` (applies D1 migrations, updates WeHa settings, deploys)
