import type { Metadata } from 'next';
import AskReader from '@/features/personal/AskReader';

export const metadata: Metadata = { title: 'Ask a Reader' };

export default function AskPage() {
  return (
    <div className="container container--narrow page-body">
      <h1 className="heading-tarot page-title page-title--site">Ask a Reader</h1>
      <AskReader />
    </div>
  );
}
