import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import PageViewBeacon from '@/features/analytics/PageViewBeacon';
import PromoLinkCatcher from '@/features/coupons/PromoLinkCatcher';
import { UserAuthProvider } from '@/lib/auth';
import { SessionStoreProvider } from '@/state/sessionStore';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <UserAuthProvider>
      <SessionStoreProvider>
        <PageViewBeacon />
        <PromoLinkCatcher />
        <Nav />
        <main>{children}</main>
        <Footer />
      </SessionStoreProvider>
    </UserAuthProvider>
  );
}
