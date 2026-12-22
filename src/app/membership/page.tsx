import type { Metadata } from "next";
import Signup from "./signup";
import "../book/book.css";
import "./membership.css";

export const metadata: Metadata = { title: "Membership" };

export default function MembershipPage() {
  return <Signup />;
}
