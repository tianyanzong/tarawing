import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Sacred spreads', description: 'Card spreads built on sacred geometry, from three cards to the Solomon star.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
