import type { Metadata } from "next";
import Paid from "./paid";
import "../book.css";

export const metadata: Metadata = { title: "Party deposit" };

export default function PaidPage() {
  return <Paid />;
}
