import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-ibm-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "نَسَق | نظام إدارة متجر الملابس",
    template: "%s | نَسَق",
  },
  description: "الأساس التقني لنظام نَسَق لإدارة متجر الملابس والمبيعات والمخزون.",
  applicationName: "نَسَق",
  appleWebApp: {
    capable: true,
    title: "نَسَق",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/brand-mark.svg",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#292724",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body className={ibmPlexSansArabic.variable}>{children}</body>
    </html>
  );
}
