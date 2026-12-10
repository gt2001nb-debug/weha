import type { Metadata } from "next";
import BookingForm from "./booking-form";
import "./book.css";

export const metadata: Metadata = { title: "Book a Birthday Party" };

export default function BookPage() {
  return <BookingForm />;
}
