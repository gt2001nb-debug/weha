import type { Metadata } from "next";
import Print from "./print";
import "../../book/book.css";

export const metadata: Metadata = { title: "Party sheet", robots: { index: false } };

export default function Page() {
  return <Print />;
}
