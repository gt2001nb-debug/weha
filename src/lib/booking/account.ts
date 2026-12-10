import type { Db } from "../db/client";
import type { Store } from "../store";
import { googleAccessToken } from "../google/auth";
import { stripeTestMode } from "../stripe";

// Which Google account (calendar + Gmail) the booking flow uses. While Stripe is on
// a test/sandbox key, everything runs on the store's test account (e.g. alwh@), so
// the real party calendar and customers are never touched. A booking made in test
// mode keeps using the test account later (staff buttons), whatever the mode is then.
export async function bookingAccount(db: Db, store: Store, test = stripeTestMode()) {
  const s = store.settings;
  if (test) {
    if (!s.booking.test) throw new Error("No test Google account set for this store");
    return { test: true, token: await googleAccessToken(db, store.id, "google-test"), calendarId: s.booking.test.calendarId, mailbox: s.booking.test.account };
  }
  return { test: false, token: await googleAccessToken(db, store.id), calendarId: s.booking.calendarId, mailbox: s.contact.email };
}
