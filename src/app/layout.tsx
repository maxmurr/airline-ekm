import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist_Mono, Noto_Sans_Thai } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { NuqsAdapter } from "nuqs/adapters/next/app";

import "../styles/globals.css";

import { ThemeProvider } from "next-themes";

import { AppSideBar } from "@/components/layouts/AppSideBar";
import { RerankerHealthProvider } from "@/components/layouts/RerankerHealthContext";
import { PostHogProvider } from "@/components/providers/PostHogProvider";
import { RuntimeEnvScript } from "@/components/RuntimeEnvScript";
import { TailwindIndicator } from "@/components/TailwindIndicator";
import { SidebarProvider } from "@/components/ui/Sidebar";
import { Toaster } from "@/components/ui/sonner";
import { env } from "@/env";

const notoSansThai = Noto_Sans_Thai({
  variable: "--font-noto-sans-thai",
  subsets: ["latin", "thai"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(env.BASE_URL),
  title: {
    default: "Airline RAG",
    template: "%s | Airline RAG",
  },
  description: "AI-powered documentation assistant for A350 FCTM/FCOM manuals",
  keywords: [
    "A350",
    "FCTM",
    "FCOM",
    "airline",
    "documentation",
    "RAG",
    "AI assistant",
  ],
  authors: [{ name: "Inox" }],
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Airline RAG",
    title: "Airline RAG",
    description:
      "AI-powered documentation assistant for A350 FCTM/FCOM manuals",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Airline RAG - AI Documentation Assistant",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Airline RAG",
    description:
      "AI-powered documentation assistant for A350 FCTM/FCOM manuals",
    images: ["/opengraph-image.png"],
  },
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)" },
    { media: "(prefers-color-scheme: dark)" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Suspense fallback={null}>
          <RuntimeEnvScript />
        </Suspense>
      </head>
      <body
        className={`${notoSansThai.variable} ${geistMono.variable} overscroll-none font-sans whitespace-pre-line antialiased`}
      >
        <NuqsAdapter>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
            <PostHogProvider>
              <RerankerHealthProvider>
                <NextTopLoader color="#3b82f6" showSpinner={false} />
                <SidebarProvider defaultOpen={true}>
                  <Suspense fallback={null}>
                    <AppSideBar />
                  </Suspense>
                  <main className="flex h-screen w-full flex-col overflow-hidden">
                    {children}
                    <Toaster />
                    <TailwindIndicator />
                  </main>
                </SidebarProvider>
              </RerankerHealthProvider>
            </PostHogProvider>
          </ThemeProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
