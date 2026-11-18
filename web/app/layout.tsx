import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { getPublicWebSettings, metadataFrom } from "@/lib/web-settings-server";

// Metadata dinamis dari pengaturan website platform (favicon, title, SEO, OG).
export async function generateMetadata(): Promise<Metadata> {
  return metadataFrom(await getPublicWebSettings());
}

// Warna bilah browser di ponsel dari pengaturan website.
export async function generateViewport(): Promise<Viewport> {
  const ws = await getPublicWebSettings();
  return /^#[0-9a-f]{6}$/i.test(ws.themeColor) ? { themeColor: ws.themeColor } : {};
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      {/* suppressHydrationWarning: ekstensi browser (mis. ColorZilla cz-shortcut-listen) suntik atribut ke <body> */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
