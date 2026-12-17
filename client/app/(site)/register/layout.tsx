import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Create account', description: 'Create a free account to keep your readings.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
