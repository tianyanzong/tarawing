import type { Metadata } from 'next';
import { serverGet } from '@/lib/api';
import type { Article } from '@/lib/types';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = await serverGet<Article>(`/api/library/${encodeURIComponent(slug)}`);
  return { title: { absolute: `${article?.title ?? 'Library'} — Tarawing` } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
