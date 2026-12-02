import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "نظام إدارة ASH" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar-EG" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
