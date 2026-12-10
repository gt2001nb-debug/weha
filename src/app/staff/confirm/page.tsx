import type { Metadata } from "next";
import StaffAction from "../staff-action";
import "../../book/book.css";

export const metadata: Metadata = { title: "Confirm party" };

export default function Page() {
  return <StaffAction kind="confirm" />;
}
