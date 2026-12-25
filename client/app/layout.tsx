import type { Metadata } from 'next';
import { connection } from 'next/server';
import { SITE_URL } from '@/lib/site';
import './globals.css';
import { fontVariables } from './fonts';

// Deliberately minimal: no Nav/Footer here. Public-facing pages get them
// from app/(site)/layout.tsx; admin pages (app/admin/...) sit outside that
// route group and so never render the end-user site chrome.
export const metadata: Metadata = {
  // Other sites need the whole address of a picture.
  metadataBase: new URL(SITE_URL),
  title: { default: 'Tarawing — Read the Cosmos. Find Your Path.', template: '%s — Tarawing' },
  description: 'Astrology, Tarot, Lenormand, and sacred-geometry card spreads with AI-generated readings.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Every page is made when it is asked for: one made during the build could not
  // carry the nonce that its scripts need (proxy.ts).
  await connection();
  return (
    <html lang="en" className={fontVariables}>
      {/* Browser extensions can add attributes before React hydrates. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
