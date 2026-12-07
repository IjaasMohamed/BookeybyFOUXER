import { company } from "@/config/company";

export function BrandLogo() {
  const src = process.env.BOOKEY_LOCKUP_PATH;
  if (!src) return <span className="logo-slot" role="img" aria-label={company.brandName}>{company.product} logo pending</span>;
  return <span className="lockup-surface">
    <picture><img src={src} alt={company.brandName} className="brand-lockup" width={108} height={108} decoding="sync" /></picture>
  </span>;
}

export function FouxerLogo() {
  const src = process.env.BOOKEY_PARENT_LOGO_PATH;
  if (!src) return <span className="logo-slot" role="img" aria-label={company.name}>Logo pending</span>;
  return <picture><img src={src} alt={company.name} className="parent-logo" width={72} height={72} loading="lazy" /></picture>;
}
