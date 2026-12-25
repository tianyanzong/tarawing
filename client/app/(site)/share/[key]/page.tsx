import type { Metadata } from 'next';
import SharedReadingView from '@/features/share/SharedReadingView';

// Someone's reading is for whoever they sent it to, not for search results.
export const metadata: Metadata = {
  title: 'Shared reading',
  robots: { index: false, follow: false },
  // Shown by chats and social sites, with the picture from opengraph-image.tsx.
  openGraph: { siteName: 'Tarawing', title: 'A shared reading', description: 'See the cards or chart and what they say.' },
};

export default async function SharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return (
    <div className="container container--narrow page-body">
      <SharedReadingView shareKey={key} />
    </div>
  );
}
