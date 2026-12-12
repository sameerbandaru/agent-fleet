import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "@openuidev/react-ui/styles/index.css";

// Variable Inter (no fixed weights), so the theme's in-between Medium (560)
// renders as set.
const inter = Inter({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Agent Fleet Cockpit — what needs you today?",
  description:
    "A live OpenUI command center for your coding agents: triage, spend, sessions, and comparisons built from real fleet data.",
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
