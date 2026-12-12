import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import DynamicBackground from "../components/DynamicBackground";
import MagicParticles from "../components/MagicParticles";
import { ErrorBoundary } from "../components/ErrorBoundary";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://tarot-kappa-two.vercel.app"),
  alternates: { canonical: "/" },
  title: {
    default: "Astral Oracle - AI-Powered Tarot Readings",
    template: "%s | Astral Oracle",
  },
  description: "Experience mystical tarot readings with AI-powered interpretations. Choose your spread, select your cards, and receive personalized insights with a beautiful Ghibli-inspired aesthetic.",
  keywords: ["tarot", "tarot reading", "AI tarot", "divination", "oracle", "spiritual guidance", "tarot cards"],
  authors: [{ name: "Astral Oracle" }],
  creator: "Astral Oracle",
  manifest: "/manifest.json",
  icons: {
    icon: "/images/ui-elements/app-icon.png",
    apple: "/images/ui-elements/app-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://astral-oracle.vercel.app",
    title: "Astral Oracle - AI-Powered Tarot Readings",
    description: "Experience mystical tarot readings with AI-powered interpretations.",
    siteName: "Astral Oracle",
  },
  twitter: {
    card: "summary_large_image",
    title: "Astral Oracle - AI-Powered Tarot Readings",
    description: "Experience mystical tarot readings with AI-powered interpretations.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  viewport: {
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#1e1b4b" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className={`${inter.className} bg-transparent`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "Astral Oracle",
              url: "https://tarot-kappa-two.vercel.app/",
              applicationCategory: "LifestyleApplication",
              operatingSystem: "Web",
              description:
                "AI-powered tarot readings with multiple spreads and Ghibli-inspired art.",
              publisher: { "@type": "Organization", name: "CK42X", url: "https://www.ck42x.com" },
            }),
          }}
        />
        <ErrorBoundary>
          <DynamicBackground />
          <MagicParticles />
          {children}
          <footer className="relative z-10 w-full pb-6 text-center text-xs text-purple-300/70">
            <a className="hover:text-purple-200" href="https://www.ck42x.com">
              More CK42X tools
            </a>
          </footer>
        </ErrorBoundary>
        <Analytics />
      </body>
    </html>
  );
}
