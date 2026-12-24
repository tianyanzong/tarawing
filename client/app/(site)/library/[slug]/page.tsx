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
        <span className="tag tag--gold mb-14">{article.category}</span>
        <h1 className="page-title page-title--document">{article.title}</h1>
        <p className="article-text">{article.body}</p>
      </div>
    </EmailsAsWritten>
  );
}
