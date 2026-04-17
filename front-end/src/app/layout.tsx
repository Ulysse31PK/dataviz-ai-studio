import "./globals.css";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Boilerplate",
  description: "Production-ready Next.js boilerplate",
};

// Root layout — locale layout ([locale]/layout.tsx) sets the actual lang + providers.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
