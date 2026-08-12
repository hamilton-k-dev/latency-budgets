import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Latency Budgets",
  description:
    "Six interfaces over one backend, measured: time to first feedback, dead time, completion and layout shift.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
