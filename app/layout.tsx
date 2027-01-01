import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZARA NEWS STUDIO | Newspaper & Video Editor",
  description: "Hindi newspaper layout editor, print-ready PDF, news video studio and admin live tools.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="hi"><body>{children}</body></html>;
}
