import type { Metadata } from "next";
import PassCheck from "./pass-check";
import "../../book/book.css";
import "../../membership/membership.css";

export const metadata: Metadata = { title: "Pass Check (staff)", robots: { index: false } };

export default function Page() {
  return <PassCheck />;
}
