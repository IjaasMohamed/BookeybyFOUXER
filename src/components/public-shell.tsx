import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { BrandLogo, FouxerLogo } from "./brand";
import { company, whatsappLink } from "@/config/company";

export function SiteHeader() {
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="masthead"><div className="frame masthead-inner">
      <Link href="/" className="brand" prefetch={false}><BrandLogo /></Link>
      <nav aria-label="Main navigation">
        <Link href="/#venues" className="nav-link" prefetch={false}>Venues</Link>
        <Link href="/account" className="nav-link" prefetch={false}>Account</Link>
        <Link href="/contact" className="nav-link nav-contact" prefetch={false}>Contact</Link>
        <label className="theme-control">
          <input type="checkbox" id="light-theme" aria-label="Light theme" />
          <span><Sun className="sun" size={18} aria-hidden="true" /><Moon className="moon" size={18} aria-hidden="true" /></span>
        </label>
      </nav>
    </div></header>
  </>;
}

export function CompanyLinks() {
  return <address className="company-links">
    <a href={company.tel}><span>Phone</span>{company.phone}</a>
    <a href={whatsappLink()}><span>WhatsApp</span>{company.phone}</a>
    <a href={company.mailto}><span>Email</span>{company.email}</a>
    <a href={company.website}><span>Website</span>{new URL(company.website).host}</a>
  </address>;
}

export function SiteFooter() {
  return <footer className="frame site-footer">
    <div className="footer-company">
      <FouxerLogo />
      <div><strong>A {company.name} product</strong><div className="footer-nav">
        <Link href="/about" prefetch={false}>About</Link>
        <Link href="/business/login" prefetch={false}>Business login</Link>
        <Link href="/contact" prefetch={false}>Contact</Link>
      </div></div>
    </div>
    <CompanyLinks />
  </footer>;
}
