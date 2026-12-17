'use client';
import CrashNotice from '@/features/site/CrashNotice';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <CrashNotice reset={reset} />;
}
