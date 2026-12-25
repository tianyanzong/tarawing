import { ImageResponse } from 'next/og';
import SharePreview, { PREVIEW_SIZE } from '@/features/share/SharePreview';
import { serverLoad } from '@/lib/api';
import type { SharedPicture } from '@/lib/types';

export const alt = 'A shared Tarawing reading';
export const size = PREVIEW_SIZE;
export const contentType = 'image/png';

/** The picture that chats and social sites put beside a share link. */
export default async function Image({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  let picture: SharedPicture | null = null;
  try {
    picture = await serverLoad<SharedPicture>(`/api/share/${encodeURIComponent(decodeURIComponent(key))}/picture`);
    // Not shared any more, so there is nothing to show.
    if (!picture) return new Response(null, { status: 404 });
  } catch {
    // The API gave no answer: the site's name is better than a broken picture.
  }
  // Kept by nobody on our side, so the picture ends with the sharing.
  return new ImageResponse(<SharePreview picture={picture} />, { ...size, headers: { 'Cache-Control': 'no-store' } });
}
