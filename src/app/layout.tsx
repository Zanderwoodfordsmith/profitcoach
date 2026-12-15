import type { Metadata, Viewport } from "next";
import { geist as geistSans, geistMono } from "@/fonts";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { JobHotkey } from "@/components/admin/roadmap/JobHotkey";
import { AvaSessionHost } from "@/components/ava/AvaSessionHost";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import { ScreenRecorderProvider } from "@/contexts/ScreenRecorderContext";

export const metadata: Metadata = {
  title: "Profit Coach",
  description: "Profit Coach",
  icons: {
    icon: "/favicon.png",
    apple: "/app-icons/apple-touch-icon.png",
  },
  // Home screen on iPhone: open full screen with the app's own name.
  appleWebApp: {
    capable: true,
    title: "Profit Coach",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#0c5290",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning
      >
        <ImpersonationProvider>
          {/* Screen recording is held back from staging and live for now. */}
          {process.env.NODE_ENV === "development" ? (
            <ScreenRecorderProvider>
              <AvaSessionHost>{children}</AvaSessionHost>
            </ScreenRecorderProvider>
          ) : (
            <AvaSessionHost>{children}</AvaSessionHost>
          )}
        </ImpersonationProvider>
        <JobHotkey />
        <SpeedInsights />
      </body>
    </html>
  );
}
