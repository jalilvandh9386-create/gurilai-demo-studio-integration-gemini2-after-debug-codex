import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RoleProvider } from "@/lib/gorilai/roles/store";
import { SessionProvider } from "@/lib/auth/sessionStore";
import { ThemeProvider } from "@/lib/gorilai/environment/themeStore";
import { OceanWaveProvider } from "@/components/gorilai/OceanWaveTransition";
import { CelebrationProvider } from "@/components/gorilai/CelebrationRain";
import { ActiveUiGate } from "@/components/gorilai/ActiveUiGate";

export const metadata: Metadata = {
  title: "گوریلای | دستیارهای هوشمند با شخصیت",
  description:
    "گوریلای یک دستیار هوشمند فارسی در فضایی استوایی است؛ هر دستیار لباس، اکسسوری و شخصیت خودش را دارد و در گفتگو زنده واکنش نشان می‌دهد.",
};

export const viewport: Viewport = {
  themeColor: "#087F8C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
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
      </head>
      <body className="min-h-full antialiased">
        <ThemeProvider>
          <CelebrationProvider>
            <OceanWaveProvider>
              <SessionProvider>
                <RoleProvider>
                  <ActiveUiGate>{children}</ActiveUiGate>
                </RoleProvider>
              </SessionProvider>
            </OceanWaveProvider>
          </CelebrationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
