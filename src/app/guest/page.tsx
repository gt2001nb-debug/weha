import type { Metadata } from "next";
import Guest from "./guest";
import "../book/book.css";

export const metadata: Metadata = { title: "Party guest list", robots: { index: false } };

export default function Page() {
  return <Guest />;
}
