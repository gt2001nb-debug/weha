import type { Metadata } from "next";
import Layout from "./layout-tool";
import "../../book/book.css";

export const metadata: Metadata = { title: "Calendar descriptions (staff)", robots: { index: false } };

export default function Page() {
  return <Layout />;
}
