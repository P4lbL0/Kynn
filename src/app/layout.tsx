import type { Metadata, Viewport } from "next";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: { default: "Kynn", template: "%s · Kynn" },
  description: SITE_DESCRIPTION,
  applicationName: "Kynn",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Kynn", statusBarStyle: "black-translucent" },
  openGraph: {
    type: "website",
    siteName: "Kynn",
    locale: "fr_FR",
    title: "Kynn — chacun son tour, et personne n'a à compter",
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kynn — chacun son tour, et personne n'a à compter",
    description: SITE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EFF2F1" },
    { media: "(prefers-color-scheme: dark)", color: "#070D0C" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
