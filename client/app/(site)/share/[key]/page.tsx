import type { Metadata } from 'next';
import SharedReadingView from '@/features/share/SharedReadingView';

// Someone's reading is for whoever they sent it to, not for search results.
export const metadata: Metadata = { title: 'Shared reading', robots: { index: false, follow: false } };

export default async function SharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <SharedReadingView shareKey={key} />
    </div>
  );
}
