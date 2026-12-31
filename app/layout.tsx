import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Newspaper Studio",
  description: "Create, edit and publish multilingual newspapers.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}