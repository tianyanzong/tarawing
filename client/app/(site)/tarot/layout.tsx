import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Tarot', description: 'Draw a tarot card and read what it says about your question.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
