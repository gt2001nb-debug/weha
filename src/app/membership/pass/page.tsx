import type { Metadata } from "next";
import PassPage from "./pass";
import "../../book/book.css";
import "../membership.css";

// no-referrer: the address holds the key to the member's billing page.
export const metadata: Metadata = { title: "My pass", referrer: "no-referrer", robots: { index: false } };

export default function Page() {
  return <PassPage />;
}
