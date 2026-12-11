import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Variable Inter (no fixed weights), so the theme's in-between Medium (560)
// renders as set.
const inter = Inter({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Agent Fleet Cockpit — your coding agents, one board",
  description:
    "A cockpit for local coding agents: live session, token, and model data from Claude Code, OpenCode, and Droid in Supabase, with an OpenUI chat that answers as fleet cards and charts. Built for Burn The Chat.",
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
