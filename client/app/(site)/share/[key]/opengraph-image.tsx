import { headers } from 'next/headers';
import { ImageResponse } from 'next/og';
import SharePreview, { PREVIEW_SIZE } from '@/features/share/SharePreview';
import { ApiError, serverLoad } from '@/lib/api';
import type { SharedPicture } from '@/lib/types';

export const alt = 'A shared Tarawing reading';
export const size = PREVIEW_SIZE;
export const contentType = 'image/png';

/** The picture that chats and social sites put beside a share link. */
export default async function Image({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  // As the proxy wrote it, so the API counts the visitor and not this server.
  const visitor = (await headers()).get('x-forwarded-for');
  let picture: SharedPicture | null = null;
  try {
    picture = await serverLoad<SharedPicture>(`/api/share/${encodeURIComponent(decodeURIComponent(key))}/picture`, visitor ? { 'X-Forwarded-For': visitor } : undefined);
    // Not shared any more, so there is nothing to show.
    if (!picture) return new Response(null, { status: 404 });
  } catch (e) {
    // Drawing costs more than the question did, so a refused visitor gets no picture either.
    if (e instanceof ApiError && e.status === 429) return new Response(null, { status: 429 });
    // The API gave no answer: the site's name is better than a broken picture.
  }
  // Kept by nobody on our side, so the picture ends with the sharing.
  return new ImageResponse(<SharePreview picture={picture} />, { ...size, headers: { 'Cache-Control': 'no-store' } });
}
