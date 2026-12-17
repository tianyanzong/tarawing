import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Astrology', description: 'Cast a birth chart, or compare it with today, another person or the year ahead.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
