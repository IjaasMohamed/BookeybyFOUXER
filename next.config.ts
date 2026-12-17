import type { NextConfig } from "next";

import { existsSync } from "node:fs";
import { join } from "node:path";

function brandAsset(name: string) {
  const file = ["svg", "png", "jpg", "jpeg", "webp"].map(ext => name + "." + ext)
    .find(file => existsSync(join(process.cwd(), "public", "brand", file)));
  return file ? "/brand/" + file : "";
}

const config: NextConfig = {
  // The delivery protocol reserves AGENTS.md for the Tech Lead and the Commands section.
  agentRules: false,
  serverExternalPackages:["pdfkit"],
  outputFileTracingIncludes:{"/api/portal":["./node_modules/@fontsource/*/files/*-400-normal.woff"]},
  async headers(){
    return ["/account","/api/customer/:path*","/manage","/ticket"].map(source=>({source,headers:[
      {key:"Cache-Control",value:"private, no-store"},
      {key:"X-Robots-Tag",value:"noindex, nofollow"},
      {key:"Referrer-Policy",value:"no-referrer"}
    ]}));
  },
  env: { BOOKEY_LOCKUP_PATH: brandAsset("bookey-logo"), BOOKEY_PARENT_LOGO_PATH: brandAsset("fouxer-logo") },
  experimental: { agentUpgrade: false, inlineCss: true },
};
export default config;
