import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { EmailsAsWritten } from '@/features/site/EmailsAsWritten';
import { serverLoad } from '@/lib/api';
import type { Article } from '@/lib/types';

type Props = { params: Promise<{ slug: string }> };

/** Asked for once per visit, although both the title and the page need it. */
const loadArticle = cache((slug: string) => serverLoad<Article>(`/api/library/${encodeURIComponent(slug)}`));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  // The page itself reports a failure.
  const article = await loadArticle(decodeURIComponent(slug)).catch(() => null);
  return { title: { absolute: `${article?.title ?? 'Library'} — Tarawing` } };
}

export default async function ArticleDetailPage({ params }: Props) {
  const { slug } = await params;
  const article = await loadArticle(decodeURIComponent(slug));
  if (!article) notFound();

  return (
    <EmailsAsWritten>
      <div className="container container--narrow page-body">
        <span className="tag tag--gold" style={{ marginBottom: 14, display: 'inline-block' }}>{article.category}</span>
        <h1 style={{ fontSize: 32, marginBottom: 20 }}>{article.title}</h1>
        <p style={{ lineHeight: 1.75, color: 'var(--parchment-dim)' }}>{article.body}</p>
      </div>
    </EmailsAsWritten>
  );
}
