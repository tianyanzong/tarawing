import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Your reading', description: 'A reading on Tarawing.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
