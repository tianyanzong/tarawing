import type { Metadata } from 'next';
import DashboardGuard from '@/features/account/DashboardGuard';

export const metadata: Metadata = { title: 'Your dashboard' };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardGuard>{children}</DashboardGuard>;
}
