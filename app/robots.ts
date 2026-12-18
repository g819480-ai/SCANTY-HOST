
import type { MetadataRoute } from "next";

const siteUrl = "https://scanty-host.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/login", "/register"],
      disallow: [
        "/admin/",
        "/bots",
        "/dashboard",
        "/deposit",
        "/deploy/",
        "/support",
        "/referrals",
        "/api/",
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
