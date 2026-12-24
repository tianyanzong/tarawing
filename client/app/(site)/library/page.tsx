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
        <h1 className="page-title page-title--site mb-8">Library</h1>
        <p className="form-note mb-30">Short reads on how to interpret what Tarawing draws for you.</p>
        <div className="stack stack--loose">
          {articles.map((a) => (
            <Link key={a.id} href={`/library/${a.slug}`} className="panel block">
              <span className="tag tag--gold mb-10">{a.category}</span>
              <h3 className="section-title mb-0">{a.title}</h3>
            </Link>
          ))}
          {articles.length === 0 && <p className="form-note">Nothing published yet.</p>}
        </div>
      </div>
    </EmailsAsWritten>
  );
}
