'use client';

import { AdminAuthProvider } from '@/lib/auth';
import { UserWorkspaceGuard } from '@/lib/authGuards';

export default function DashboardGuard({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <UserWorkspaceGuard>{children}</UserWorkspaceGuard>
    </AdminAuthProvider>
  );
}
