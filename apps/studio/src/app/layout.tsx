import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Providers } from "@/components/providers";
import { StudioShell } from "@/components/shell/studio-shell";
import { getStudioShellStatus } from "@/lib/studio-context";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Mailshot Studio",
    template: "%s — Mailshot Studio",
  },
  description:
    "Visual email studio, sequence workflow canvas, broadcast console, and AWS operations for Mailshot.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const shellStatus = getStudioShellStatus();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
    >
      <body>
        <Providers>
          <StudioShell status={shellStatus}>{children}</StudioShell>
        </Providers>
      </body>
    </html>
  );
}
