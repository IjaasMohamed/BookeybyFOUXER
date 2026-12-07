import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { bookey } from "@/lib/config";
import "./globals.css";

const display = localFont({
  src: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2",
  variable: "--display", display: "swap", weight: "700",
});
const sans = localFont({
  src: [
    { path: "../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff2", weight: "600" },
  ],
  variable: "--sans", display: "swap", preload: false,
});

export const metadata: Metadata = {
  title: bookey.name,
  description: "Discover gaming centres and futsal courts across Sri Lanka.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en" className={display.variable + " " + sans.variable}><body>{children}</body></html>;
}
