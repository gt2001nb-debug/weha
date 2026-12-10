// Prints SQL that creates/updates the West Hartford store and its settings.
//   npm run db:seed:local   (local D1)    npm run db:seed:remote   (live D1)
// Values come from the current WeHa setup (Dec 2026). Edit here or, later, in a settings page.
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
    driveFolderName: "Party Themes",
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

const hosts = (process.env.WEHA_HOSTS ?? "westhartford.angellandstc.com,weha.summer-dust-930f.workers.dev,localhost").split(",").map((h) => h.trim());
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const now = Math.floor(Date.now() / 1000);
const json = JSON.stringify(settings);

const sql = [
  `INSERT INTO stores (id, slug, name, settings, created_at, updated_at) VALUES (${q(crypto.randomUUID())}, 'weha', 'Angel Land West Hartford', ${q(json)}, ${now}, ${now})`,
  `  ON CONFLICT(slug) DO UPDATE SET settings = excluded.settings, updated_at = excluded.updated_at;`,
  ...hosts.map(
    (h) => `INSERT OR IGNORE INTO store_hosts (hostname, store_id) SELECT ${q(h)}, id FROM stores WHERE slug = 'weha';`,
  ),
].join("\n");
process.stdout.write(sql + "\n");
