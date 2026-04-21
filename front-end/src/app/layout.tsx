import './globals.css';

import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: {
    default: 'DataViz AI Studio',
    template: '%s — DataViz AI Studio',
  },
  description: 'Assistant IA pour la gestion de votre business — ventes, stocks, rapports',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'DataViz',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#00c6ff',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

// Root layout — locale layout ([locale]/layout.tsx) sets the actual lang + providers.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="DataViz" />
        <meta name="theme-color" content="#00c6ff" />
      </head>
      <body>{children}</body>
    </html>
  );
}
