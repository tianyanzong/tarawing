import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Library', description: 'Articles on tarot, astrology and the cards.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
