import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Navbar from "@/components/Navbar";
import TabBar from "@/components/TabBar";
import Providers from "@/components/Providers";
import AppBackground from "@/components/AppBackground";
import RegisterServiceWorker from "@/components/RegisterServiceWorker";
import OfflineBanner from "@/components/OfflineBanner";

// Self-hosted variable fonts (app/fonts/*.woff2). Unlike next/font/google,
// these are bundled from the repo, so builds never fetch Google Fonts and
// can't fail when that request does (a known Vercel/CI flake).
const oswald = localFont({
  src: "./fonts/oswald.woff2",
  weight: "500 700",
  variable: "--font-oswald",
});

const inter = localFont({
  src: "./fonts/inter.woff2",
  weight: "400 600",
  variable: "--font-inter",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  weight: "500 700",
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Stat-Fit",
  description: "Track your workout routine",
  manifest: "/manifest.webmanifest",
  applicationName: "Stat·Fit",
  icons: {
    icon: "/icon-192x192.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Stat·Fit",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#1b1b1d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${oswald.variable} ${inter.variable} ${jetbrainsMono.variable} font-sans antialiased`}
      >
        <Providers>
          <RegisterServiceWorker />
          <OfflineBanner />
          <div className="relative mx-auto flex min-h-screen max-w-md flex-col bg-iron">
            <AppBackground />
            <div className="relative z-10 flex min-h-screen flex-col">
              <Navbar />
              <main className="flex-1 overflow-y-auto pb-20 pt-14">{children}</main>
              <TabBar />
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
