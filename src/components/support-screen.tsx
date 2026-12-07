import Link from "next/link";
import { buttonVariants } from "@/components/ui/primitives";
import { company } from "@/config/company";

export function SupportScreen({ status }: { status: 404 | 500 }) {
  const missing = status === 404;
  return <main id="main" className="frame information" tabIndex={-1}>
    <p className="eyebrow">{status}</p>
    <h1>{missing ? "Page not found" : "Something went wrong"}</h1>
    <p>{missing ? "This page may have moved. The venue directory is available from the home page." : "Try opening the directory again, or contact " + company.name + " for help."}</p>
    <Link className={buttonVariants()} href="/" prefetch={false}>Back to discovery</Link>
  </main>;
}
