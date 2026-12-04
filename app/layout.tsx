import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SCANTY HOST",
  description: "WhatsApp Bot Hosting Platform",
  applicationName: "SCANTY HOST",
  appleWebApp: {
    capable: true,
    title: "SCANTY HOST",
    statusBarStyle: "black-translucent"
  },
  icons: {
    icon: "/icon",
    apple: "/apple-icon"
  }
};

export const viewport: Viewport = {
  themeColor: "#07111f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
