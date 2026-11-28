import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import { UserAuthProvider } from '@/lib/auth';
import { SessionStoreProvider } from '@/state/sessionStore';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <UserAuthProvider>
      <SessionStoreProvider>
        <Nav />
        <main>{children}</main>
        <Footer />
      </SessionStoreProvider>
    </UserAuthProvider>
  );
}
