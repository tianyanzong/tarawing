import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'FAQ', description: 'Answers to common questions about Tarawing.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
