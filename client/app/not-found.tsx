import type { Metadata } from 'next';
import BrandLogo from '@/components/BrandLogo';
import Notice from '@/features/site/Notice';

export const metadata: Metadata = { title: 'Page not found' };

// Outside both route groups: it also answers mistyped admin addresses, so it
// carries no public navigation.
export default function NotFound() {
  return (
    <main className="notice-page">
      <BrandLogo variant="horizontal" />
      <Notice title="This page does not exist" message="The address may be mistyped, or the page has moved." />
    </main>
  );
}
