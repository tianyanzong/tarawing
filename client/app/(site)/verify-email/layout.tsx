import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Verify your email', description: 'Confirm the email address on your account.' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
