import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZARA NEWS REEL STUDIO",
  description: "Create professional Hindi news reels with your own digital news studio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="hi"><body>{children}</body></html>;
}
