import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { company, companyDescription } from "@/config/company";
import { SiteFooter, SiteHeader } from "@/components/public-shell";
import "./globals.css";

const display = localFont({
  src: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2",
  variable: "--display", display: "optional", weight: "700",
});
const sans = localFont({
  src: [
    { path: "../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff2", weight: "600" },
  ],
  variable: "--sans", display: "swap", preload: false,
});

export const metadata: Metadata = {
  title: company.brandName, description: companyDescription,
  applicationName: company.brandName, creator: company.name, publisher: company.name,
  authors: [{ name: company.name, url: company.website }],
  icons: { icon: "/brand/bookey-emblem.svg", apple: "/brand/icon-192.png" },
  other: { "support-email": company.email, "support-phone": company.tel, "support-whatsapp": company.whatsapp },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en" className={display.variable + " " + sans.variable}><body><SiteHeader />{children}<SiteFooter /></body></html>;
}
