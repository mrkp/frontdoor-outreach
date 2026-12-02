import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Front Door Outreach",
  description: "The door that comes to her: proactive recovery outreach for development finance.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-ink px-5 py-3 text-white">
          <Link href="/" className="text-lg font-bold tracking-tight">
            Front Door <span className="text-amber">Outreach</span>
          </Link>
          <nav className="flex gap-4 text-sm text-white/80">
            <Link href="/" className="hover:text-white">Map</Link>
            <Link href="/outreach" className="hover:text-white">Call list</Link>
            <a href="/frontdoor.html" className="hover:text-white">Web Front Door</a>
          </nav>
          <span className="ml-auto rounded-full bg-amber px-2.5 py-0.5 text-xs font-bold text-ink">
            Prototype · synthetic data · not a DBJ system
          </span>
        </header>
        {children}
      </body>
    </html>
  );
}
