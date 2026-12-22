// Prints SQL that creates/updates the West Hartford store and its settings.
//   npm run db:seed:local   (local D1)    npm run db:seed:remote   (live D1)
// Values come from the current WeHa setup (Dec 2026). Edit here or, later, in a settings page.
import { StoreSettings } from "../src/lib/settings";

const settings = StoreSettings.parse({
  storeCode: "ALWH",
  timeZone: "America/New_York",
  contact: {
    displayName: "Angel Land West Hartford",
    address: "1433 New Britain Ave, West Hartford, CT 06110",
    phone: "(860) 606-0990",
    phoneCanText: false,
    email: "weha@angellandstc.com",
    homeUrl: "https://www.angellandstc.com/west-hartford-home",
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
    includedPizzas: 2,
    slotLabels: { "10:00": "10:00am-12pm", "12:30": "12:30pm-2:30pm", "15:00": "3pm-5pm", "17:30": "5:30pm-7:30pm" },
    calendarId: "weha@angellandstc.com",
    confirmWithinHours: 48,
    formTemplateKey: "weha/templates/reservation-form-wix.pdf",
    // Same wording as the paper reservation form (12 lines to initial, then the party schedule).
    policies: [
      "I understand that in the rare event of cancellation due to circumstances beyond Angel Land's best ability to prevent, I may be ask to reschedule.",
      "I understand that this will not be a private party, and the play area will remain open to the public.",
      "I understand that my party time begins at the start of my scheduled time slot, regardless of my arrival time, and will end when the time slot is over.",
      "I understand that I may not have access to the party room until 15 minutes or less before our scheduled time slot.",
      "I understand that while we are allowed to bring our own refreshments and food for adults, we’ll stick to simple, low-mess snacks, aromatic or messy foods (like rice, spaghetti, and chips) and wheeled coolers are strictly prohibited, food that requires additional heating are also prohibited. The room must be left clean to avoid additional maintenance and cleaning fees; if you are unsure if a food item is permitted, please consult with us in advance.",
      "I understand that ONLY guests who checked in and wearing the provided wristband are allowed inside the party room.",
      "I understand that my guest may NOT enter the Angel Land before my arrival",
      "I understand that it is my responsibility to inform my guests that shoes are not permitted in the venue and that socks are required for entry into Angel Land (Children enters play structure must wear Angel Land grippy socks). Socks are available for purchase at the front desk if the guest doesn’t have one.",
      "I understand that, unless arranged in advance, I usually cannot extend my party time because another event may be scheduled immediately after mine.",
      "I understand that the party decorations including balloons and backdrops are property of Angel Land and cannot be taken with me, if my guest takes anything in the party room, I will be responsible.",
      "I understand that it’s important for us to finish up and leave the party room at the end of our scheduled time so the Angel Land staff can prepare for the next celebration. If we happen to go a bit overtime, there may be a $100 fee for every additional 10 minutes. We’ll do our best to stay on schedule. Thank you for your understanding!",
      "I understand the Party Schedule will be as follow"
    ],
    schedule: [
      "- 15 minutes before: Party host begins check-in.",
      "- 0:00 – 0:50: Welcome & Free Play. Kids arrive and explore the playground.",
      "- 0:50 – 1:20: Pizza arrive and Cake Cutting & Gift Opening. (must bring your own cake and candle)",
      "You will cut the cake and lead the \"Happy Birthday\" song.",
      "- 1:20 – 1:45: Free Play",
      "- 1:45 – 2:00: Staff will start cleanup the room, settling final bill, all guests must vacate the party room by the end of time slot.",
      "Guests are welcome to continue enjoying the play area for the remainder of the day."
    ],
    nonRefundableText:
      "I understand that the deposit is non-refundable and serves solely to secure the date and time of the event.",
    sockPrice: "$3.49",
    test: { account: "alwh@angellandstc.com", calendarId: "alwh@angellandstc.com" },
  },
  sites: { customer: "westhartford.angellandstc.com", staff: "alwh.angellandstc.com" },
  membership: {
    name: "Monthly Pass",
    priceCents: 3999,
    interval: "day", // TESTING: charged every day. Change to "month" for the real pass.
    taxPercent: 6.35,
    adultsPerChild: 2,
    maxChildren: 10,
    graceDays: 3,
    allowLive: false,
    appUrl: "https://alwh.playbaseusa.com/app", // sold only in the parents' app (Tom, 12/22)
  },
});

const hosts = (process.env.WEHA_HOSTS ?? "westhartford.angellandstc.com,alwh.angellandstc.com,weha.summer-dust-930f.workers.dev,localhost").split(",").map((h) => h.trim());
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
