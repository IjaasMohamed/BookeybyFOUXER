"use client";
import { SiteFooter, SiteHeader } from "@/components/public-shell";
import { SupportScreen } from "@/components/support-screen";
import { company } from "@/config/company";
import "./globals.css";

export default function GlobalError() {
  return <html lang="en"><head><title>{"Error · " + company.brandName}</title></head>
    <body><SiteHeader /><SupportScreen status={500} /><SiteFooter /></body></html>;
}
