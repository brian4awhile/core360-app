import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CORE360 Billing",
  description: "SENERGY360 estimates, invoices and payments",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
