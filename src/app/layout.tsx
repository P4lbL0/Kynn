import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Kynn", template: "%s · Kynn" },
  description:
    "L'organisation des familles nombreuses : tâches, rotation équitable, calendrier partagé et budget du foyer.",
  applicationName: "Kynn",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Kynn", statusBarStyle: "black-translucent" },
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
