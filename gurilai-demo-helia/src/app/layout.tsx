import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RoleProvider } from "@/lib/gorilai/roles/store";
import { ThemeProvider } from "@/lib/gorilai/environment/themeStore";
import { TropicalBackdrop } from "@/components/gorilai/TropicalBackdrop";
import { PixelLeafProvider as OceanWaveProvider } from "@/components/gorilai/PixelLeafTransition";
import { CelebrationProvider } from "@/components/gorilai/CelebrationRain";

export const metadata: Metadata = {
  title: "گوریلای | دستیارهای هوشمند با شخصیت",
  description:
    "گوریلای یک دستیار هوشمند فارسی در فضایی استوایی است؛ هر دستیار لباس، اکسسوری و شخصیت خودش را دارد و در گفتگو زنده واکنش نشان می‌دهد.",
};

export const viewport: Viewport = {
  themeColor: "#F4F8FF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Let Android Chrome resize the content area for the virtual keyboard.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://cdn.jsdelivr.net/gh/AmirAbbasVafaee/persian-fonts-cdn@main/css/peyda.css"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full antialiased">
        <ThemeProvider>
          <TropicalBackdrop />
          <CelebrationProvider>
            <OceanWaveProvider>
              <RoleProvider>{children}</RoleProvider>
            </OceanWaveProvider>
          </CelebrationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
