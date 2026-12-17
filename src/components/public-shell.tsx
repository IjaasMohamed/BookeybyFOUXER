"use client";
import {LanguageMenu,useWords,Required} from "@/i18n/provider";
import {Installation} from "./installation";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { BrandLogo, FouxerLogo } from "./brand";
import { company, whatsappLink } from "@/config/company";

export function SiteHeader() {
  const tr=useWords();
  return <>
    <a className="skip" href="#main"><Required en={"Skip to content"}/></a>
    <header className="masthead"><div className="frame masthead-inner">
      <Link href="/" className="brand" prefetch={false}><BrandLogo /></Link>
      <nav aria-label={tr("Main navigation")}>
        <Link href="/#venues" className="nav-link" prefetch={false}><Required en={"Venues"}/></Link>
        <Link href="/account" className="nav-link" prefetch={false}><Required en={"Account"}/></Link>
        <Link href="/contact" className="nav-link nav-contact" prefetch={false}><Required en={"Contact"}/></Link>
        <label className="theme-control">
          <input type="checkbox" id="light-theme" aria-label={tr("Light theme")} />
          <span><Sun className="sun" size={18} aria-hidden="true" /><Moon className="moon" size={18} aria-hidden="true" /></span>
        </label>
      </nav>
      <LanguageMenu/>
    </div></header>
  </>;
}

export function CompanyLinks() {
  return <address className="company-links">
    <a href={company.tel}><span><Required en={"Phone"}/></span>{company.phone}</a>
    <a href={whatsappLink()}><span>WhatsApp</span>{company.phone}</a>
    <a href={company.mailto}><span><Required en={"Email"}/></span>{company.email}</a>
    <a href={company.website}><span><Required en={"Website"}/></span>{new URL(company.website).host}</a>
  </address>;
}

export function SiteFooter() {
  return <footer className="frame site-footer">
    <div className="footer-company">
      <FouxerLogo />
      <div><strong>A {company.name} product</strong><div className="footer-nav">
        <Link href="/about" prefetch={false}><Required en={"About"}/></Link>
        <Link href="/legal" prefetch={false}><Required en="Policies"/></Link>
        <Link href="/business/login" prefetch={false}><Required en={"Business login"}/></Link>
        <Link href="/contact" prefetch={false}><Required en={"Contact"}/></Link>
      </div></div>
    </div>
    <CompanyLinks />
    <Installation/>
  </footer>;
}
