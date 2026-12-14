import type { Metadata } from 'next';
import AskReader from '@/features/personal/AskReader';

export const metadata: Metadata = { title: 'Ask a Reader' };

export default function AskPage() {
  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 20 }}>Ask a Reader</h1>
      <AskReader />
    </div>
  );
}
