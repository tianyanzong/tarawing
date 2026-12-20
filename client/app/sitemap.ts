import type { MetadataRoute } from 'next';
import { serverGet } from '@/lib/api';
import { SITE_URL } from '@/lib/site';
import type { Article } from '@/lib/types';

// Articles are added by admins, so the list is made when it is asked for.
export const dynamic = 'force-dynamic';

const PAGES = ['/', '/tarot', '/astrology', '/spreads', '/ask', '/membership', '/library', '/faq', '/terms', '/privacy'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await serverGet<Article[]>('/api/library') ?? [];
  return [...PAGES, ...articles.map((article) => `/library/${encodeURIComponent(article.slug)}`)]
    .map((path) => ({ url: `${SITE_URL}${path}` }));
}
