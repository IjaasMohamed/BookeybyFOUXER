import Head from "next/head";
import { SiteFooter, SiteHeader } from "@/components/public-shell";
import { SupportScreen } from "@/components/support-screen";
import { company } from "@/config/company";

export default function ServerError() {
  return <>
    <Head><title>{"Error · " + company.brandName}</title></Head>
    <SiteHeader /><SupportScreen status={500} /><SiteFooter />
  </>;
}
