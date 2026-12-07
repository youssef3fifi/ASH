import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  display: "swap",
});

export const metadata: Metadata = { title: "نظام إدارة ASH" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar-EG" dir="rtl" className={cairo.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
