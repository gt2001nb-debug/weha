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
  }),
});
export type StoreSettings = z.infer<typeof StoreSettings>;
