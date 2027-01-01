import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZARA NEWS STUDIO | AI News Video Studio",
  description: "AI news scripts, video creation tools, YouTube upload and admin live studio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="hi"><body>{children}</body></html>;
}
