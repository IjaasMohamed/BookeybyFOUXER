import type { MetadataRoute } from "next";
import { company, companyDescription } from "@/config/company";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: company.brandName, short_name: company.product, description: companyDescription,
    start_url: "/", scope: "/", id:"/", display: "standalone", background_color: "#FBF6EC", theme_color: "#0B2545",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
