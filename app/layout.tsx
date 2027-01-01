import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZARA AI STUDIO",
  description: "ZARA AI STUDIO — आपका AI क्रिएटर और बिजनेस मार्केटिंग स्टूडियो।",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="hi"><body>{children}</body></html>;
}
