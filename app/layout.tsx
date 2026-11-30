import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Jost } from "next/font/google";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument-serif",
});

const jost = Jost({
  weight: ["300", "400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-jost",
});

export const metadata: Metadata = {
  title: {
    default: "Charlotte — Pâtisserie",
    template: "%s — Charlotte Pâtisserie",
  },
  description:
    "Hand-finished cakes and petite pâtisserie, baked to order for birthdays, weddings and quiet little celebrations.",
};

export const viewport: Viewport = {
  themeColor: "#FAF6F4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${instrumentSerif.variable} ${jost.variable} antialiased`}
    >
      <body className="min-h-dvh bg-ground font-sans text-ink">{children}</body>
    </html>
  );
}
