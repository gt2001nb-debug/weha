import { z } from "zod";

// What the booking page sends. Field names match the paper/PDF form.
const t = (max = 200) => z.string().trim().max(max);
const num = z.union([z.string(), z.number()]).transform((v) => String(v).trim()).pipe(z.string().max(6));

export const BookingForm = z.object({
  party_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  party_time: z.string().regex(/^\d{2}:\d{2}$/),
  child_name: t(80).min(1),
  child_age: num,
  approx_children: num,
  parent_name: t(80).min(1),
  best_number: t(40).min(7),
  secondary_number: t(40).optional().default(""),
  email: z.string().trim().max(120).email(),
  secondary_email: t(120).optional().default(""),
  package: z.string().min(1).max(20), // package code, e.g. "premium"
  additional_kids: num,
  additional_adults: num,
  theme: t(80).optional().default(""),
  theme_later: z.boolean().optional().default(false),
  addon_skip: z.boolean().optional().default(false),
  cheese_pizza: num.optional().default("0"),
  pepperoni_pizza: num.optional().default("0"),
  initials: z.array(t(4).min(1)).min(1).max(30),
  parent_name_p2: t(80).min(1),
  signed_date: t(12), // M/D/YYYY on the customer's device
  signature_png: z.string().max(200_000).regex(/^data:image\/png;base64,/),
  signature2_png: z.string().max(200_000).regex(/^data:image\/png;base64,/),
  website: z.string().optional(), // spam trap, must stay empty
});
export type BookingForm = z.infer<typeof BookingForm>;

/** Stored in bookings.details */
export type BookingDetails = Omit<BookingForm, "signature_png" | "signature2_png" | "website"> & {
  stripe_session?: string;
  payment_intent?: string;
  amount_cents?: number;
  deposit_notes?: string;
  overbooked?: boolean;
  test?: boolean;
  files?: { form?: string; quote?: string; sig1?: string; sig2?: string; receipt?: string; extra?: string[] };
  /** In-store bookings: deposit paid at the desk. */
  pay?: { method: "cash" | "zelle"; amountCents: number; date: string; by: string };
  staff_account?: string;
  upload_key?: string;
  emails?: { customer?: string; staff?: string };
  confirmed_by?: string;
  confirmed_at?: string;
  declined_by?: string;
  declined_at?: string;
  paid_at?: string;
  guest_token?: string;
  guest_link?: string;
  staff_print_link?: string;
  day_ticked?: boolean;
  /** Guest list steps, kept current by the hourly progress job (progress.ts). */
  letter_sent?: boolean;
  letter_sent_on?: string; // YYYY-MM-DD
  guest_submitted?: boolean;
  submitted_on?: string; // YYYY-MM-DD
  log?: string[];
};
