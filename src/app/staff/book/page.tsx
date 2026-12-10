import type { Metadata } from "next";
import BookingForm from "../../book/booking-form";
import "../../book/book.css";

export const metadata: Metadata = { title: "In-store booking (staff)", robots: { index: false } };

// Front-desk iPad: in-store booking with a cash or Zelle deposit (staff sign-in required).
export default function StaffBookPage() {
  return <BookingForm staff />;
}
