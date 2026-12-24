import type { Metadata } from 'next';
import { AdminAuthProvider } from '@/lib/auth';
import { AdminAccessGate } from '@/lib/authGuards';

export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <AdminAccessGate>{children}</AdminAccessGate>
    </AdminAuthProvider>
  );
}
