import type { Metadata } from "next";
import ThemesGallery from "./gallery";

export const metadata: Metadata = { title: "Party Themes" };

// Pre-built page; the pictures load in the browser from /api/themes.
export default function ThemesPage() {
  return <ThemesGallery />;
}
