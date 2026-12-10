import type { Metadata } from "next";
import StaffAction from "../staff-action";
import "../../book/book.css";

export const metadata: Metadata = { title: "Date not available" };

export default function Page() {
  return <StaffAction kind="decline" />;
}
