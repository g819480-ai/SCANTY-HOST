
import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = "https://scanty-host.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),

  title: {
    default: "SCANTY HOST | WhatsApp Bot Hosting",
    template: "%s | SCANTY HOST",
  },

  description:
    "SCANTY HOST is a WhatsApp bot hosting and management platform. Deploy, manage and monitor your WhatsApp bots from one convenient dashboard.",

  applicationName: "SCANTY HOST",

  verification: {
    google: "-gKBrLbKeTIZD7Sgfp3B1Q_hl82qu3J16LWNYppT_OE",
  },

  keywords: [
    "SCANTY HOST",
    "Scanty Host Ghana",
    "WhatsApp bot hosting",
    "WhatsApp bot deployment",
    "WhatsApp bot manager",
    "WhatsApp automation hosting",
  ],

  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "SCANTY HOST",
    title: "SCANTY HOST | WhatsApp Bot Hosting",
    description:
      "Deploy, manage and monitor your WhatsApp bots with SCANTY HOST.",
  },

  twitter: {
    card: "summary",
    title: "SCANTY HOST | WhatsApp Bot Hosting",
    description:
      "Deploy and manage your WhatsApp bots with SCANTY HOST.",
  },

  robots: {
    index: true,
    follow: true,
  },

  appleWebApp: {
    capable: true,
    title: "SCANTY HOST",
    statusBarStyle: "black-translucent",
  },

  icons: {
    icon: "/icon",
    apple: "/apple-icon",
  },
};

export const viewport: Viewport = {
  themeColor: "#07111f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
