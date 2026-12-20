import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "@openuidev/react-ui/styles/index.css";

// Variable Inter (no fixed weights), so the theme's in-between Medium (560)
// renders as set.
const inter = Inter({
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Agent Fleet — one place to pick up where your coding agents left off",
  description:
    "A live OpenUI workspace for overnight coding agents: a Morning Brief of what needs review, token reports, handoffs, and a Monid evidence check before shipping.",
  openGraph: {
    type: "website",
    siteName: "Agent Fleet",
    title: "Agent Fleet — what needs you today?",
    description:
      "Review overnight coding-agent work, check a page against its approved reference with Monid evidence, and hand off the next step. Every answer is an OpenUI screen.",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Agent Fleet — Check before shipping" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Agent Fleet — what needs you today?",
    description:
      "Review overnight coding-agent work, compare Monid captures before shipping, and hand off the next step.",
    images: ["/og.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
