import { z } from "zod";

// Per-store settings. Every value that differs between stores goes here.
export const StoreSettings = z.object({
  storeCode: z.string().length(4), // used in Booking IDs, e.g. ALWH
  timeZone: z.string(),
  contact: z.object({
    displayName: z.string(),
    address: z.string(),
    phone: z.string(),
    phoneCanText: z.boolean(),
    email: z.string(),
    homeUrl: z.string().url().optional(), // store website home page (logo link)
  }),
  branding: z.object({
    logoUrl: z.string().optional(),
    colors: z.object({
      primary: z.string(), // buttons, accents
      text: z.string(),
      header: z.string(), // header band
      background: z.string(),
    }),
    fontHeading: z.string(),
    fontBody: z.string(),
  }),
  themes: z.object({
    title: z.string(),
    subtitle: z.string(),
    driveFolderId: z.string().optional(),
    driveFolderName: z.string().optional(), // used to find the folder when no id is set
  }),
  booking: z.object({
    slots: z.array(z.string()), // "10:00"
    partyLengthMinutes: z.number(),
    roomsPerSlot: z.number(),
    minDaysAhead: z.number(),
    maxMonthsAhead: z.number(),
    depositCents: z.number(),
    cardFeePercent: z.number(),
    taxPercent: z.number(),
    packages: z.array(
      z.object({
        code: z.string(),
        name: z.string(),
        priceCents: z.number(),
        includedKids: z.number(),
        includedAdults: z.number(),
        extraChildCents: z.number(),
      }),
    ),
    extraAdultCents: z.number(),
    extraPizzaCents: z.number(),
    includedPizzas: z.number(),
    // How each slot is written for customers, e.g. {"10:00": "10:00am-12pm"}.
    slotLabels: z.record(z.string(), z.string()),
    // Google Calendar that holds the parties (source of truth for open slots).
    calendarId: z.string(),
    // Hours staff have to confirm a pending online booking.
    confirmWithinHours: z.number(),
    // Reservation form PDF template (fillable) in object storage, e.g. "weha/templates/x.pdf".
    formTemplateKey: z.string().optional(),
    // The lines the parent initials, in order; the last one is followed by `schedule`.
    policies: z.array(z.string()),
    schedule: z.array(z.string()),
    nonRefundableText: z.string(),
    sockPrice: z.string(),
    // While Stripe runs on a test/sandbox key, everything uses this Google account
    // (its calendar and Gmail) instead of the real store account.
    test: z.object({ account: z.string(), calendarId: z.string() }).optional(),
  }),
  // Web addresses: customer pages on one, staff pages on the other. Left out = no split.
  sites: z.object({ customer: z.string(), staff: z.string() }).optional(),
  // Recurring membership pass (Stripe subscription). Left out = the store has no pass.
  membership: z.object({
    name: z.string(),
    priceCents: z.number().int().positive(), // per child, before tax
    // How often Stripe charges. Switching affects new sign-ups only; people who
    // already joined keep the interval they signed up with.
    interval: z.enum(["day", "week", "month", "year"]),
    taxPercent: z.number().min(0),
    adultsPerChild: z.number().int().min(0),
    maxChildren: z.number().int().min(1),
    graceDays: z.number().int().min(0), // still let in this many days after a failed renewal
    // false = sign-up only works on a Stripe test/sandbox key, never a live one.
    allowLive: z.boolean(),
    // Set = the pass is sold only in the parents' app at this address: /membership sends
    // people there and new sign-ups are refused here. Existing passes keep working.
    appUrl: z.url().optional(),
  }).optional(),
});
export type StoreSettings = z.infer<typeof StoreSettings>;
