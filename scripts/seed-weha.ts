// Creates/updates the West Hartford store and its settings. Run:
//   DATABASE_URL=... npx tsx scripts/seed-weha.ts
// Values come from the current WeHa setup (Dec 2026). Edit here or, later, in the settings page.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { stores, storeHosts } from "../src/lib/db/schema";
import { StoreSettings } from "../src/lib/settings";

const settings = StoreSettings.parse({
  storeCode: "ALWH",
  timeZone: "America/New_York",
  contact: {
    displayName: "Angel Land West Hartford",
    address: "1433 New Britain Ave, West Hartford, CT",
    phone: "(860) 606-0990",
    phoneCanText: false,
    email: "weha@angellandstc.com",
  },
  branding: {
    colors: { primary: "#E8599F", text: "#31306D", header: "#FFD84D", background: "#FFFDF6" },
    fontHeading: "Fredoka",
    fontBody: "system-ui",
  },
  themes: {
    title: "Party Themes",
    subtitle: "Tap a picture to see it bigger. Themes come with our Premium Package.",
    driveFolderId: process.env.WEHA_THEMES_FOLDER_ID || undefined,
  },
  booking: {
    slots: ["10:00", "12:30", "15:00", "17:30"],
    partyLengthMinutes: 120,
    roomsPerSlot: 3,
    minDaysAhead: 10,
    maxMonthsAhead: 6,
    depositCents: 20000,
    cardFeePercent: 5,
    taxPercent: 6.35,
    packages: [
      { code: "basic", name: "Basic", priceCents: 45000, includedKids: 10, includedAdults: 11, extraChildCents: 3500 },
      { code: "premium", name: "Premium", priceCents: 55000, includedKids: 10, includedAdults: 11, extraChildCents: 4500 },
    ],
    extraAdultCents: 395,
    extraPizzaCents: 2500,
  },
});

const hosts = (process.env.WEHA_HOSTS ?? "westhartford.angellandstc.com,localhost").split(",");

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const db = drizzle(sql);
  const [s] = await db
    .insert(stores)
    .values({ slug: "weha", name: "Angel Land West Hartford", settings })
    .onConflictDoUpdate({ target: stores.slug, set: { settings, updatedAt: new Date() } })
    .returning();
  for (const h of hosts)
    await db.insert(storeHosts).values({ hostname: h.trim(), storeId: s.id }).onConflictDoNothing();
  console.log("store", s.id, "hosts", hosts.join(", "));
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
