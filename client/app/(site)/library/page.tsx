import Link from 'next/link';
import { EmailsAsWritten } from '@/features/site/EmailsAsWritten';
import { serverLoad } from '@/lib/api';
import type { ArticleSummary } from '@/lib/types';

// Admins publish at any time, and the API is not there while the site is built.
export const dynamic = 'force-dynamic';

export default async function LibraryPage() {
  const articles = await serverLoad<ArticleSummary[]>('/api/library') ?? [];

  return (
    <EmailsAsWritten>
      <div className="container container--narrow page-body">
        <h1 style={{ fontSize: 34, marginBottom: 8 }}>Library</h1>
        <p className="form-note" style={{ marginBottom: 30 }}>Short reads on how to interpret what Tarawing draws for you.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {articles.map((a) => (
            <Link key={a.id} href={`/library/${a.slug}`} className="panel" style={{ display: 'block' }}>
              <span className="tag tag--gold" style={{ marginBottom: 10, display: 'inline-block' }}>{a.category}</span>
              <h3 style={{ fontSize: 19 }}>{a.title}</h3>
            </Link>
          ))}
          {articles.length === 0 && <p className="form-note">Nothing published yet.</p>}
        </div>
      </div>
    </EmailsAsWritten>
  );
}
