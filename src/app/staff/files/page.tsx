import type { Metadata } from "next";
import Files from "./files";
import "../../book/book.css";

export const metadata: Metadata = { title: "Booking files" };

export default function Page() {
  return <Files />;
}
