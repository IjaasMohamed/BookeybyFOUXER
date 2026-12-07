import type { Metadata } from "next";
import type { ReactNode } from "react";
import { bookey } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: bookey.name,
  description: "Discover gaming centres and futsal courts across Sri Lanka.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
