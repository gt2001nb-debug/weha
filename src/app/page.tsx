import Link from "next/link";

// Placeholder home while the booking pages are rebuilt one by one.
export default function Home() {
  return (
    <>
      <header className="hdr"><h1>Birthday Parties</h1><p>New booking pages are on the way.</p></header>
      <main className="wrap" style={{ textAlign: "center" }}>
        <p><Link href="/themes">See Party Themes</Link></p>
      </main>
    </>
  );
}
