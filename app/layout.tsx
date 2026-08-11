import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ARC Labs — Connectivity Scanner",
  description:
    "Scan any endpoint for DNS, TCP, TLS, redirects, latency, and security headers. Free, open source, no account required to start.",
  openGraph: {
    title: "ARC Labs — Connectivity Scanner",
    description:
      "Free · Open Source. Check reachability, TLS, and security headers on any URL — with prioritized fixes.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
